-- Pandoc Lua filter: turn an inline raw HTML <br> (used inside table cells of
-- AI output) into a real line break in the .docx.
function RawInline(el)
  if el.format:match('html') and el.text:match('^<br%s*/?>$') then
    return pandoc.LineBreak()
  end
end
