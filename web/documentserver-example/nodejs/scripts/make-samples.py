#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Euro-Office contributors
# SPDX-License-Identifier: CC0-1.0
"""Write the hand-authored text format samples to public/samples.

Each file packs the import edge cases of its format into a few pages.
Run again after editing: python3 scripts/make-samples.py
"""
import base64
import pathlib
import struct
import zipfile
import zlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'samples'
TITLE = 'Euro-Office sample'


def png(width=48, height=48):
    rows = b''
    for y in range(height):
        rows += b'\0' + b''.join(
            bytes((40 + 4 * x, 90 + 3 * y, 200)) if (x // 8 + y // 8) % 2 else bytes((250, 190, 40))
            for x in range(width))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))


PNG = png()
PNG64 = base64.b64encode(PNG).decode()

CHAPTERS = [
    ('Chapter 1: Text', 'Plain paragraphs with <em>emphasis</em>, <strong>bold</strong> and Unicode: '
     'Grüße, Ærøskøbing, Żółć, Ελληνικά, Русский, 日本語, 中文, עברית, العربية, emoji 🎉.'),
    ('Chapter 2: Structure', 'A second chapter so the table of contents has entries. '
     'It has a footnote<sup>1</sup> and a long paragraph. ' + 'Lorem ipsum dolor sit amet. ' * 20),
    ('Chapter 3: Picture', 'The chapter ends with an embedded picture.'),
]


def md():
    return f'''# {TITLE} (Markdown)

Paragraph with *emphasis*, **bold**, ***both***, ~~strike~~, `inline code` and a [link](https://example.org).
Line ending with two spaces
forces a break. Escapes: \\*not italic\\*, 5 \\< 6, a \\| pipe.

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
| pipe \\| inside | | -3 |

## Code

```js
function hello(name) {{
  return `Hello, ${{name}}!`;
}}
```

    indented code block

> Quote level one
>> Quote level two

---

Footnote reference[^1] and an HTML <sub>sub</sub> tag.

![inline picture](data:image/png;base64,{PNG64})

[^1]: The footnote text.
'''


def txt():
    lines = [
        f'{TITLE} (plain text, UTF-8 with BOM, CRLF line endings)',
        '',
        'German: Grüße aus Köln, ß ä ö ü',
        'Nordic: Ærøskøbing, Åland',
        'Polish: Zażółć gęślą jaźń',
        'Greek: Ελληνικά   Cyrillic: Русский',
        'CJK: 日本語のテキスト, 中文文本, 한국어',
        'Right to left: עברית, العربية',
        'Emoji: 🎉 👍🏽 👩‍💻',
        '',
        'Tab\tseparated\tcolumns',
        'Trailing spaces   ',
        'A very long line without breaks: ' + 'word ' * 60,
        '',
        '    indented with spaces',
        '\tindented with a tab',
        '',
        'End of file without a final newline',
    ]
    return '\ufeff' + '\r\n'.join(lines)


def csv():
    rows = ['id,name,city,amount,percent,date,note']
    names = ['Alice Example', 'Bob Example', 'Çağla Örnek', '山田 太郎', 'Zoë "Zed" Doe']
    cities = ['Berlin', 'Köln', 'São Paulo', 'Москва', '東京']
    for i in range(1, 201):
        note = ''
        if i % 10 == 0:
            note = '"line one\nline two"'
        elif i % 7 == 0:
            note = '"comma, inside"'
        elif i % 5 == 0:
            note = '"quote ""inside"""'
        name = names[i % 5].replace('"', '""')
        if '"' in names[i % 5]:
            name = f'"{name}"'
        rows.append(f'{i},{name},{cities[i % 5]},{i * 13.37 - 500:.2f},{i % 100}%,2026-{i % 12 + 1:02d}-{i % 28 + 1:02d},{note}')
    rows.append('201,,"",0,,, ')
    return '\n'.join(rows) + '\n'


def html():
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{TITLE} (HTML)</title>
<style>
  body {{ font-family: Georgia, serif; }}
  h1 {{ color: #1f4e79; border-bottom: 2px solid #1f4e79; }}
  .note {{ background: #fff3cd; padding: 6px; }}
  td, th {{ border: 1px solid #999; padding: 4px; }}
</style>
</head>
<body>
<h1>{TITLE} (HTML)</h1>
<p>Text with <b>bold</b>, <i>italic</i>, <u>underline</u>, <s>strike</s>, <sup>super</sup>, <sub>sub</sub>,
<span style="color:#c00000">red</span>, <span style="font-size:18pt">18pt</span>,
<span style="font-family:'Courier New'">monospace</span> and a <a href="https://example.org">link</a>.</p>
<p class="note">Paragraph styled by a CSS class.</p>
<p style="text-align:center">Centered</p><p style="text-align:right">Right aligned</p>
<h2>Lists</h2>
<ol><li>First<ul><li>Nested</li><li>Nested two</li></ul></li><li>Second</li></ol>
<h2>Table</h2>
<table style="border-collapse:collapse">
<tr><th>Item</th><th>Qty</th><th>Price</th></tr>
<tr><td>Grüße</td><td style="text-align:right">2</td><td style="text-align:right">1.50</td></tr>
<tr><td colspan="2">Merged cells</td><td style="background:#ddebf7">3.00</td></tr>
<tr><td rowspan="2">Row span</td><td>a</td><td>b</td></tr>
<tr><td>c</td><td>d</td></tr>
</table>
<h2>Picture</h2>
<p><img src="data:image/png;base64,{PNG64}" alt="checker picture" width="96" height="96"></p>
<blockquote>Block quote</blockquote>
<pre>preformatted
    text   with spaces</pre>
<hr>
<p>Unicode: 日本語, العربية, emoji 🎉</p>
</body>
</html>
'''


def rtf_text(text):
    return ''.join(c if ord(c) < 128 else f'\\u{ord(c) if ord(c) < 32768 else ord(c) - 65536}?' for c in text)


def rtf():
    cell = '\\clbrdrt\\brdrs\\clbrdrl\\brdrs\\clbrdrb\\brdrs\\clbrdrr\\brdrs'
    rows = ''.join(
        '\\trowd\\trgaph108' + ''.join(f'{cell}\\cellx{x}' for x in (2500, 5000, 7500))
        + ''.join(f'\\pard\\intbl {v}\\cell' for v in values) + '\\row\n'
        for values in (('\\b Item\\b0', '\\b Qty\\b0', '\\b Price\\b0'),
                       (rtf_text('Grüße'), '2', '1.50'), (rtf_text('日本語'), '1', '3.00')))
    return (
        '{\\rtf1\\ansi\\ansicpg1252\\deff0\n'
        '{\\fonttbl{\\f0\\froman Times New Roman;}{\\f1\\fswiss Arial;}{\\f2\\fmodern Courier New;}}\n'
        '{\\colortbl;\\red192\\green0\\blue0;\\red31\\green78\\blue121;\\red255\\green243\\blue205;}\n'
        f'{{\\info{{\\title {TITLE} (RTF)}}}}\n'
        f'\\pard\\sa200\\f1\\fs36\\cf2\\b {TITLE} (RTF)\\b0\\cf0\\fs24\\par\n'
        '\\pard\\sa120\\f0 Text with \\b bold\\b0, \\i italic\\i0, \\ul underline\\ulnone, \\strike strike\\strike0, '
        'x\\super 2\\nosupersub, H\\sub 2\\nosupersub O, {\\cf1 red}, {\\highlight3 highlighted}, '
        '{\\fs36 18pt} and {\\f2 Courier New}.\\par\n'
        f'\\pard\\sa120 Unicode escapes: {rtf_text("Grüße, Żółć, Ελληνικά, Русский, 日本語, עברית")}.\\par\n'
        '\\pard\\qc Centered\\par\\pard\\qr Right aligned\\par\\pard\\qj Justified paragraph. '
        + 'Lorem ipsum dolor sit amet. ' * 8 + '\\par\n'
        '\\pard\\fi-360\\li720\\sa60{\\pntext\\bullet\\tab}Bullet one\\par\n'
        '\\pard\\fi-360\\li720\\sa60{\\pntext\\bullet\\tab}Bullet two\\par\n'
        '\\pard\\fi-360\\li720\\sa60{\\pntext 1.\\tab}Numbered one\\par\n'
        '\\pard\\fi-360\\li720\\sa200{\\pntext 2.\\tab}Numbered two\\par\n'
        + rows +
        '\\pard\\sa120 Picture:\\par\n'
        f'{{\\pict\\pngblip\\picw48\\pich48\\picwgoal1440\\pichgoal1440 {PNG.hex()}}}\\par\n'
        'Footnote reference{\\super\\chftn}{\\footnote\\pard\\plain{\\super\\chftn} The footnote text.}\\par\n'
        '\\page\\pard Second page after a page break.\\par\n'
        '}\n')


def xhtml(title, body):
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en">
<head><meta charset="utf-8"/><title>{title}</title></head>
<body>{body}</body>
</html>
'''


def epub(path):
    chapters = []
    for i, (title, text) in enumerate(CHAPTERS, 1):
        body = f'<h1>{title}</h1><p>{text}</p>'
        if i == 2:
            body += ('<aside epub:type="footnote" id="fn1"><p><sup>1</sup> The footnote text.</p></aside>')
        if i == 3:
            body += '<p><img src="picture.png" alt="checker picture"/></p>'
        chapters.append((f'chapter{i}.xhtml', title, xhtml(title, body)))
    nav = xhtml('Contents', '<nav epub:type="toc"><h1>Contents</h1><ol>' + ''.join(
        f'<li><a href="{name}">{title}</a></li>' for name, title, _ in chapters) + '</ol></nav>')
    manifest = ''.join(f'<item id="c{i}" href="{name}" media-type="application/xhtml+xml"/>'
                       for i, (name, _, _) in enumerate(chapters, 1))
    spine = ''.join(f'<itemref idref="c{i}"/>' for i in range(1, len(chapters) + 1))
    opf = f'''<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:5b0f6a52-8f1e-4d0b-9a57-0e7d2b6f1c01</dc:identifier>
<dc:title>{TITLE} (EPUB)</dc:title><dc:language>en</dc:language><dc:creator>Euro-Office contributors</dc:creator>
<meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>{manifest}
<item id="pic" href="picture.png" media-type="image/png"/></manifest>
<spine>{spine}</spine>
</package>
'''
    container = ('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
                 '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>'
                 '</rootfiles></container>')
    fixed = (2026, 1, 1, 0, 0, 0)
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype', fixed), 'application/epub+zip', zipfile.ZIP_STORED)
        files = [('META-INF/container.xml', container), ('OEBPS/content.opf', opf), ('OEBPS/nav.xhtml', nav),
                 ('OEBPS/picture.png', PNG)] + [(f'OEBPS/{name}', content) for name, _, content in chapters]
        for name, content in files:
            z.writestr(zipfile.ZipInfo(name, fixed), content, zipfile.ZIP_DEFLATED)


def fb2():
    sections = ''
    for i, (title, text) in enumerate(CHAPTERS, 1):
        text = text.replace('<sup>1</sup>', '<a l:href="#n1" type="note">1</a>')
        for html_tag, fb2_tag in (('em', 'emphasis'), ('strong', 'strong')):
            text = text.replace(f'<{html_tag}>', f'<{fb2_tag}>').replace(f'</{html_tag}>', f'</{fb2_tag}>')
        picture = '<image l:href="#picture.png"/>' if i == 3 else ''
        sections += f'<section><title><p>{title}</p></title><p>{text}</p>{picture}</section>\n'
    return f'''<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
<description><title-info><genre>reference</genre><author><nickname>Euro-Office contributors</nickname></author>
<book-title>{TITLE} (FB2)</book-title><lang>en</lang></title-info>
<document-info><author><nickname>Euro-Office contributors</nickname></author><date>2026</date>
<id>5b0f6a52-8f1e-4d0b-9a57-0e7d2b6f1c02</id><version>1.0</version></document-info></description>
<body><title><p>{TITLE} (FB2)</p></title>
{sections}</body>
<body name="notes"><section id="n1"><title><p>1</p></title><p>The footnote text.</p></section></body>
<binary id="picture.png" content-type="image/png">{PNG64}</binary>
</FictionBook>
'''


if __name__ == '__main__':
    for name, content in (('sample.md', md()), ('sample.txt', txt()), ('sample.csv', csv()),
                          ('sample.html', html()), ('sample.rtf', rtf()), ('sample.fb2', fb2())):
        (OUT / name).write_bytes(content.encode('utf-8'))
    epub(OUT / 'sample.epub')
