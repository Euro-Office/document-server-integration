# Euro-Office sample (Markdown)

Paragraph with *emphasis*, **bold**, ***both***, ~~strike~~, `inline code` and a [link](https://example.org).
Line ending with two spaces
forces a break. Escapes: \*not italic\*, 5 \< 6, a \| pipe.

## Lists

1. First
2. Second
   - nested bullet
     - deeper, with `code`
   - [ ] open task
   - [x] done task
3. Third

## Table

| Left | Center | Right |
|:-----|:------:|------:|
| a | **b** | 1.50 |
| Grüße | 日本語 | 1,000 |
| pipe \| inside | | -3 |

## Code

```js
function hello(name) {
  return `Hello, ${name}!`;
}
```

    indented code block

> Quote level one
>> Quote level two

---

Footnote reference[^1] and an HTML <sub>sub</sub> tag.

![inline picture](data:image/png;base64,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)

[^1]: The footnote text.
