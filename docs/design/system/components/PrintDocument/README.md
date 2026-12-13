# PrintDocument

Printable school document: header, table and signature lines.

A4 portrait, `@page { size: A4; margin: 15mm }`, always light. Header: 56 px mark, school name (Plus Jakarta 800), one contact line, reference block right; title in `sunrise-700` caps tracking 0.08em with the meta row (class, section, shift, teacher, printed date); closed by a 2 px slate-900 rule. Table: 12 px Inter, 1 px slate-300 borders, slate-100 header, `break-inside: avoid` rows. Signatures: 40 px space over a slate-500 line, role and name beneath. Hide the app shell with `print:hidden`.
