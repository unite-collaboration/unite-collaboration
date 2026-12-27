---

title: Files and search
description: What happens to files, and how the search finds things.
---

## Files

Drop files on the _Files_ page or on the _Files_ tab of any record, or put them into its text. The tab has all files of
the record and says which of them are in the text. On the _Files_ page, unite asks what a new file belongs to, and you can filter by the
name of that as well: a contract is easy to find by its project. You can also show only one kind, such as pictures or PDFs. A file stays with the record it was added to. A
file can be up to 200 MB. It has a name, a description, comments and a history like everything else.

Files stay on the server and are loaded from there, so opening one takes a connection. What you add without a
connection waits on your device and is uploaded later.

After the upload, the server reads what is in the file:

| Kind                                          | What is read                        |
| --------------------------------------------- | ----------------------------------- |
| PDF                                           | Text; scanned pages are recognized  |
| Pictures                                      | Printed text, in German and English |
| Word, Excel, PowerPoint, OpenDocument         | Text                                |
| Text files, such as Markdown, CSV and JSON    | Text                                |
| Everything else, such as videos or old `.doc` | Nothing; the file itself works      |

This happens on your server, without any AI service. The text only helps to find the file. In a photo
without a word that can be read with some certainty, there is none. The
description is yours: only you, or an agent you ask, writes it.

A deleted file stays in the [trash](/docs/using/history-and-trash/) for 30 days. Then its content is removed
from the bucket as well, unless another file has the same content.

## Search

Press _Search_, or Ctrl+K (⌘K). The button at the end of the field narrows it down to one kind,
such as documents. There are two kinds of results:

- **Matches** contain your words, in any form ("Rechnungen" for "Rechnung"), inside longer words
  ("Angebotserstellung" for "Angebot"), and with typos if nothing else fits.
- **About something similar** are guesses by a small language model that runs on your server
  ([EmbeddingGemma 2](https://huggingface.co/google/embeddinggemma-2)). It also knows what pictures show:
  "cat on a sofa" finds the photo. New content takes from seconds to a few minutes to appear here.

Without a connection, the search looks through what is on your device, for exact words only.
