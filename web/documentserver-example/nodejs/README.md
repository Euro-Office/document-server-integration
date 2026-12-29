## Overview

This example will help you integrate ONLYOFFICE Docs into your web application on Node.js.

**Please note**: It is intended for testing purposes and demonstrating functionality of the editors. Do NOT use this integration example on your own server without proper code modifications! In case you enabled the test example, disable it before going for production.

## For Windows

### Step 1. Install ONLYOFFICE Docs

Download and install ONLYOFFICE Docs (packaged as Document Server).

See the detailed guide to learn how to [install Document Server for Windows](https://helpcenter.onlyoffice.com/installation/docs-developer-install-windows.aspx).

### Step 2. Download the Node.js code for the editors integration

Download the [Node.js example](https://api.onlyoffice.com/docs/docs-api/samples/language-specific-examples/) from our site.

To connect the editors to your website, specify the path to the editors installation and the path to the storage folder in the *config/default.json* file:

```
"storageFolder": "./files"
"storagePath": "/files"
"siteUrl": "https://documentserver/"
```

where the **documentserver** is the name of the server with the ONLYOFFICE Document Server installed, the **storageFolder** and **storagePath** are the paths where files will be created and stored. You can set an absolute path. For example, *D:\\\\folder*. Please note that on Windows OS the double backslash must be used as a separator.

When you pick **Create and open document from URL**, and when you restore a document from a URL, the example downloads that file itself. It only fetches from the hosts listed in `allowedFileHosts`, and from the host of `siteUrl` when `siteUrl` is a full URL:

```
"allowedFileHosts": ["https://documentserver/"]
```

List every host you want to open a file from. The host a request names for itself never counts as allowed, since that would let any caller have the example fetch from wherever it likes. If `siteUrl` is a relative path and the list is empty there is no host the example will fetch from, so both of those actions fail until you add one.

When `token.enable` and `token.useforrequest` are both on, the download link shown in the browser carries a token of its own, and that token is valid only for the file and user folder it was built for. Its lifetime is `token.downloadUrlExpiresIn`, one hour by default, which is longer than `token.expiresIn` because a link is clicked some time after the page was drawn. A token in the `Authorization` header of a `/download` or `/history` request must likewise name that request's file, folder and, for `/history`, version: the document server's own token does, through the URL it signs, while any other token signed with the same secret is refused.

The WOPI pages read the discovery from `internalSiteUrl`, or from `siteUrl` when that is a full URL. A relative `siteUrl` is never completed with the host of a request, so with a relative `siteUrl` set `internalSiteUrl` to the address the example can reach the Document Server at. Each WOPI page issues an access token for its file and user folder, valid for ten hours and signed with a key the example creates at start, so open WOPI sessions need to be reopened after the example restarts, and the example has to run as a single process.

Behind a proxy, the example builds its own links from the `X-Forwarded-Host`, `X-Forwarded-Proto`, `X-Forwarded-Prefix` and `X-Forwarded-Path` headers. A value is used only if it is a plain `host[:port]`, `http` or `https`, or an absolute path without quotes, spaces, backslashes, `?` or `#`; otherwise the request's own host, scheme and path apply.

If you want to experiment with the editor configuration, modify the [parameters](https://api.onlyoffice.com/docs/docs-api/usage-api/advanced-parameters/) in the `/editor` route of the *app.js* file.

### Step 3. Install Node.js environment

Install the **node.js** environment which is going to be used to run the Node.js project. Please follow the link at the [official website](https://nodejs.org/en/download/) choosing the correct version for your Windows OS (32-bit or 64-bit).

### Step 4. Configure JWT 

Open the *config/default.json* file and enable JWT:

```
{
    "server": {
        "token": {
            "enable": true
        }
    }
}
```

Also, [specify the same secret key](https://helpcenter.onlyoffice.com/installation/docs-configure-jwt.aspx) as used in your Document Server: 

```
{
    "server": {
        "token": {
            "secret": "euro-office-dev-jwt-secret-key-2026"
        }
    }
}
```

### Step 5. Run the Node.js code

We will run the code in Node.js runtime environment and will interact with it using the **command line interface (cmd)**.

1. Launch the **Command Prompt** and switch to the folder with the Node.js project code, for example:

    ```
    cd /d "C:\Node.js Example"
    ```

2. Node.js comes with a package manager, **node package manager (npm)**, which is automatically installed along with Node.js. To run the Node.js code, install the project modules using the following *npm* command:

    ```
    npm install
    ```

	A new *node_modules* folder will be created in the project folder.

3. Run the project using the **Command Prompt**:

    ```
    node bin/www
    ```

4. See the result in your browser using the address:

    ```
    http://localhost:3000
    ```

### Step 6. Check accessibility

In case the example and Document Server are installed on different computers, make sure that your server with the example installed has access to the Document Server with the address which you specify instead of **documentserver** in the configuration files. 

Make sure that the Document Server has access to the server with the example installed with the address which you specify instead of **example.com** in the configuration files.

## For Linux

### Step 1. Install ONLYOFFICE Docs

Download and install ONLYOFFICE Docs (packaged as Document Server).

See the detailed guide to learn how to [install Document Server for Linux](https://helpcenter.onlyoffice.com/installation/docs-developer-install-ubuntu.aspx).

### Step 2. Install the prerequisites and run the website with the editors

1. Install **Node.js**:

    ```
    curl -sL https://deb.nodesource.com/setup_14.x | sudo -E bash -
    ```

    ```
    sudo apt-get install -y nodejs
    ```

2. Download the archive with the Node.js example and unpack it:

    ```
    wget https://github.com/ONLYOFFICE/document-server-integration/releases/latest/download/Node.js.Example.zip
    ```

    ```
    unzip Node.js.Example.zip
    ```

3. Change the current directory for the project directory:

    ```
    cd Node.js\ Example/
    ```

4. Install the dependencies:

    ```
    npm install
    ```

5. Edit the *config/default.json* configuration file. Specify the name of your local server with the ONLYOFFICE Document Server installed.

    ```
    nano config/default.json
    ```

	Edit the following lines:

    ```
    "storageFolder": "./files"
    "storagePath": "/files"
    "siteUrl": "https://documentserver/"
    ```

	where the **documentserver** is the name of the server with the ONLYOFFICE Document Server installed, the **storageFolder** and **storagePath** are the paths where files will be created and stored. Please note that you must have read and write permissions to the folder. If you do not have them, please use the next command:
   ```
   sudo chmod -R ugo+rw /{path}
   ```

   Enable JWT:

    ```
    {
      "server": {
        "token": {
          "enable: true
        }
      }
    }
    ```

    Also, [specify the same secret key](https://helpcenter.onlyoffice.com/installation/docs-configure-jwt.aspx) as used in your Document Server: 

    ```
    {
      "server": {
        "token": {
          "secret": "euro-office-dev-jwt-secret-key-2026"
        }
      }
    }
    ```

6. Run the project with Node.js:

    ```
    nodejs bin/www
    ```

7. See the result in your browser using the address:

    ```
    http://localhost:3000
    ```

### Step 3. Check accessibility

In case the example and Document Server are installed on different computers, make sure that your server with the example installed has access to the Document Server with the address which you specify instead of **documentserver** in the configuration files. 

Make sure that the Document Server has access to the server with the example installed with the address which you specify instead of **example.com** in the configuration files.

## Important security info

Please keep in mind the following security aspects when you are using test examples:

* There is no protection of the storage from unauthorized access since there is no need for authorization.
* There are no checks against parameter substitution in links, since the parameters are generated by the code according to the pre-arranged scripts.
* There are no data checks in requests of saving the file after editing, since each test example is intended for requests only from ONLYOFFICE Document Server.
* There are no prohibitions on using test examples from other sites, since they are intended to interact with ONLYOFFICE Document Server from another domain.