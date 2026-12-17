// SPDX-FileCopyrightText: 2026 Euro-Office contributors
// SPDX-License-Identifier: Apache-2.0

// debug drawer for the editor page: command service buttons, events log, callbacks of this file
var debugDrawer = function (config) {
    if (config.type === "mobile" || config.type === "embedded") return;

    var maxEvents = 200;
    var loggedEvents = ["onAppReady", "onDocumentReady", "onDocumentStateChange", "onError", "onWarning", "onInfo"];
    var callbackStatus = {
        1: "editing", 2: "ready to save", 3: "save error", 4: "closed, no changes", 6: "forcesave", 7: "forcesave error"
    };
    var commandErrors = {
        1: "key missing or not found", 2: "callback url not correct", 3: "internal server error",
        4: "no changes", 5: "command not correct", 6: "invalid token"
    };
    var storageKey = "debugDrawer";
    var events = [];
    var params = new URL(location.href).searchParams;
    var fileName = params.get("fileName") || config.document.title;

    var state = { open: false, tab: "actions" };
    try {
        Object.assign(state, JSON.parse(localStorage.getItem(storageKey)));
    } catch (e) {}
    var saveState = function () {
        try {
            localStorage.setItem(storageKey, JSON.stringify(state));
        } catch (e) {}
    };

    var el = function (tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    var clock = function (date) { return date.toTimeString().substring(0, 8); };
    var short = function (text, max) { return text.length > max ? text.substring(0, max) + "…" : text; };
    var pretty = function (text) {
        try {
            return JSON.stringify(JSON.parse(text), null, 2);
        } catch (e) {
            return text;
        }
    };
    // collapsible row: one summary line, full text below
    var entry = function (time, title, detail, body, isError) {
        var row = el("details", "debug-entry" + (isError ? " debug-error" : ""));
        var summary = el("summary");
        summary.append(el("span", "debug-time", time), el("b", null, title), el("span", "debug-detail", detail));
        row.append(summary, el("pre", null, body));
        return row;
    };

    var drawer = el("div");
    drawer.id = "debugDrawer";
    drawer.innerHTML =
        '<button type="button" class="debug-handle" title="Debug tools (Ctrl+Shift+D)">Debug</button>' +
        '<aside class="debug-panel">' +
            '<nav class="debug-tabs">' +
                '<button type="button" data-tab="actions">Actions</button>' +
                '<button type="button" data-tab="events">Events <span class="debug-badge"></span></button>' +
                '<button type="button" data-tab="callbacks">Callbacks <span class="debug-badge"></span></button>' +
            '</nav>' +
            '<section data-pane="actions">' +
                '<div class="debug-toolbar debug-wrap">' +
                    '<button type="button" class="debug-button" data-command="forcesave">Forcesave</button>' +
                    '<button type="button" class="debug-button" data-command="info">Info</button>' +
                    '<button type="button" class="debug-button" data-command="drop">Drop</button>' +
                    '<button type="button" class="debug-button debug-copy">Copy link</button>' +
                    '<button type="button" class="debug-button debug-second-user">Open as second user</button>' +
                '</div>' +
                '<div class="debug-list"></div>' +
            '</section>' +
            '<section data-pane="events">' +
                '<div class="debug-toolbar">' +
                    '<input type="search" class="debug-filter" placeholder="Filter events" />' +
                    '<button type="button" class="debug-button debug-clear">Clear</button>' +
                '</div>' +
                '<ul class="debug-list debug-events"></ul>' +
            '</section>' +
            '<section data-pane="callbacks">' +
                '<div class="debug-toolbar">' +
                    '<span class="debug-hint">Last callbacks for this file</span>' +
                    '<button type="button" class="debug-button debug-refresh">Refresh</button>' +
                '</div>' +
                '<div class="debug-list debug-callbacks"></div>' +
            '</section>' +
        '</aside>';
    document.body.appendChild(drawer);

    var find = function (selector) { return drawer.querySelector(selector); };
    var badge = function (tab, count) {
        find('[data-tab="' + tab + '"] .debug-badge').textContent = count || "";
    };
    var visible = function (tab) { return state.open && state.tab === tab; };

    var renderEvents = function () {
        badge("events", events.length);
        if (!visible("events")) return;
        var filter = find(".debug-filter").value.toLowerCase();
        var list = find(".debug-events");
        list.replaceChildren();
        events.forEach(function (event) {
            if (filter && (event.name + " " + event.payload).toLowerCase().indexOf(filter) === -1) return;
            var item = el("li");
            item.title = event.payload;
            item.append(el("span", "debug-time", event.time), el("b", null, event.name),
                el("span", "debug-detail", event.payload));
            list.append(item);
        });
    };

    var loadCallbacks = function () {
        var list = find(".debug-callbacks");
        fetch("callbacks?fileName=" + encodeURIComponent(fileName))
            .then(function (response) { return response.json(); })
            .then(function (callbacks) {
                badge("callbacks", callbacks.length);
                list.replaceChildren();
                if (!callbacks.length) list.append(el("p", "debug-hint", "No callbacks yet"));
                callbacks.slice().reverse().forEach(function (callback) {
                    var status = callbackStatus[callback.status] || "status " + callback.status;
                    list.append(entry(clock(new Date(callback.time)), status, (callback.users || []).join(", "),
                        JSON.stringify(callback, null, 2), callback.status === 3 || callback.status === 7));
                });
            })
            .catch(function (e) { list.replaceChildren(el("p", "debug-hint debug-error", String(e))); });
    };

    var render = function () {
        drawer.classList.toggle("open", state.open);
        document.body.classList.toggle("debug-open", state.open);
        drawer.querySelectorAll("[data-tab]").forEach(function (tab) {
            tab.classList.toggle("active", tab.dataset.tab === state.tab);
        });
        drawer.querySelectorAll("[data-pane]").forEach(function (pane) {
            pane.hidden = pane.dataset.pane !== state.tab;
        });
        renderEvents();
        if (visible("callbacks")) loadCallbacks();
    };
    var toggle = function () {
        state.open = !state.open;
        saveState();
        render();
    };

    config.events = config.events || {};
    var names = loggedEvents.filter(function (name) { return !config.events[name]; });
    names.concat(Object.keys(config.events)).forEach(function (name) {
        var handler = config.events[name];
        config.events[name] = function (event) {
            console.debug("[editor event]", name, event);
            var payload = event && event.data !== undefined ? JSON.stringify(event.data) : "";
            events.unshift({ time: clock(new Date()), name: name, payload: short(payload || "", 300) });
            if (events.length > maxEvents) events.pop();
            renderEvents();
            if (handler) return handler.apply(this, arguments);
        };
    });

    find(".debug-handle").addEventListener("click", toggle);
    document.addEventListener("keydown", function (e) {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
            e.preventDefault();
            toggle();
        }
    });
    drawer.querySelectorAll("[data-tab]").forEach(function (tab) {
        tab.addEventListener("click", function () {
            state.tab = tab.dataset.tab;
            saveState();
            render();
        });
    });

    find(".debug-filter").addEventListener("input", renderEvents);
    find(".debug-clear").addEventListener("click", function () {
        events = [];
        renderEvents();
    });
    find(".debug-refresh").addEventListener("click", loadCallbacks);

    find(".debug-copy").addEventListener("click", function () {
        var copy = navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject();
        copy.catch(function () { prompt("Copy link", location.href); });
    });
    find(".debug-second-user").addEventListener("click", function () {
        var secondUser = new URL(location.href);
        secondUser.searchParams.set("userid", params.get("userid") === "uid-2" ? "uid-1" : "uid-2");
        window.open(secondUser.href, "_blank");
    });

    var results = find('[data-pane="actions"] .debug-list');
    drawer.querySelectorAll("[data-command]").forEach(function (button) {
        button.addEventListener("click", function () {
            var command = button.dataset.command;
            var time = clock(new Date());
            var show = function (status, body, isError) {
                results.prepend(entry(time, command, status, body, isError));
            };
            fetch("command", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ c: command, key: config.document.key })
            })
                .then(function (response) {
                    return response.text().then(function (text) {
                        var data = {};
                        try {
                            data = JSON.parse(text);
                        } catch (e) {}
                        var ok = response.ok && data.error === 0;
                        var status = ok ? "ok" : !response.ok ? "HTTP " + response.status
                            : "error " + data.error + (commandErrors[data.error] ? " (" + commandErrors[data.error] + ")" : "");
                        show(status + "  " + short(response.ok ? text : data.error || text, 80), pretty(text), !ok);
                    });
                })
                .catch(function (e) { show(String(e), String(e), true); });
        });
    });

    render();
};
