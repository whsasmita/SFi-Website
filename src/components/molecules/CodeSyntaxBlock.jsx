import React, { useMemo } from 'react';

const TOKEN_REGEX =
  /(#[^\n]*)|(<[^>\s]+>)|("(?:[^"\\]|\\.)*"(?:@[a-zA-Z-]+|\^\^[a-zA-Z0-9:_-]+)?)|(\b(?:@prefix|PREFIX|SELECT|WHERE|OPTIONAL|UNION|BIND|FILTER|AS|DISTINCT|LIMIT|OFFSET|ORDER|BY|DESC|ASC|GROUP|VALUES|a)\b)|(\b[a-zA-Z_][a-zA-Z0-9_-]*:[a-zA-Z0-9_.-]*)|(\?[a-zA-Z0-9_]+)/g;

/**
 * Lazy-Loaded RDF Turtle & SPARQL Syntax Highlighter (`CodeSyntaxBlock`)
 * Loaded dynamically ONLY when the user switches to the `Turtle` or `SPARQL` tab.
 */
export default function CodeSyntaxBlock({ code = '' }) {
  const tokens = useMemo(() => {
    const parts = [];
    let lastIndex = 0;
    let match;
    TOKEN_REGEX.lastIndex = 0;

    while ((match = TOKEN_REGEX.exec(code)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'plain', text: code.slice(lastIndex, match.index) });
      }
      const [full, comment, uri, literal, keyword, qname, variable] = match;
      let type = 'plain';
      if (comment) type = 'comment';
      else if (uri) type = 'uri';
      else if (literal) type = 'literal';
      else if (keyword) type = 'keyword';
      else if (qname) type = 'qname';
      else if (variable) type = 'var';

      parts.push({ type, text: full });
      lastIndex = match.index + full.length;
    }

    if (lastIndex < code.length) {
      parts.push({ type: 'plain', text: code.slice(lastIndex) });
    }
    return parts;
  }, [code]);

  return (
    <pre className="sifi-pre-scroll-x">
      <code>
        {tokens.map((tok, idx) => {
          if (tok.type === 'plain') return tok.text;
          const color =
            tok.type === 'comment'
              ? '#64748b'
              : tok.type === 'keyword'
                ? '#f472b6'
                : tok.type === 'uri'
                  ? '#38bdf8'
                  : tok.type === 'literal'
                    ? '#34d399'
                    : tok.type === 'qname'
                      ? '#93c5fd'
                      : '#fcd34d';
          return (
            <span key={idx} style={{ color }}>
              {tok.text}
            </span>
          );
        })}
      </code>
    </pre>
  );
}
