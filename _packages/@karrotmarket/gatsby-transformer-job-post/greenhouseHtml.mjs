// @ts-check

import sanitizeHtml from 'sanitize-html';

const CSS_LENGTHS =
  /^(?:0|\d+(?:\.\d+)?(?:px|%|em|rem))(?:\s+(?:0|\d+(?:\.\d+)?(?:px|%|em|rem))){0,3}$/;

/** @type {Record<string, string[]>} */
const ALLOWED_CLASSES = {
  div: ['content-intro', 'content-conclusion'],
  img: ['not-prose'],
};

/** @param {string} style */
const normalizeStyle = (style) =>
  style
    .split(';')
    .map((declaration) => {
      const colon = declaration.indexOf(':');
      return colon === -1
        ? declaration.trim()
        : `${declaration.slice(0, colon).trim()}:${declaration.slice(colon + 1).trim()}`;
    })
    .filter((declaration) => declaration !== '')
    .join(';');

/** @type {sanitizeHtml.Transformer} */
function stripPasteResidue(tagName, attribs) {
  const allowedClasses = ALLOWED_CLASSES[tagName] ?? [];
  const classes = (attribs.class ?? '')
    .split(/\s+/)
    .filter((name) => allowedClasses.includes(name));

  return {
    tagName,
    attribs: Object.fromEntries(
      Object.entries({
        ...attribs,
        class: classes.join(' '),
        ...(attribs.style !== undefined && { style: normalizeStyle(attribs.style) }),
      }).filter(
        ([name, value]) => !name.startsWith('data-') && !(name === 'class' && value === ''),
      ),
    ),
  };
}

// Same parser and serializer with nothing removed, so the output compares byte for byte with the sanitized one.
/** @type {sanitizeHtml.IOptions} */
const KEEP_EVERYTHING = {
  allowedTags: false,
  allowedAttributes: false,
  allowVulnerableTags: true,
  allowedSchemesAppliedToAttributes: [],
  transformTags: { '*': stripPasteResidue },
};

/** @type {sanitizeHtml.IOptions} */
const SANITIZE_OPTIONS = {
  allowedTags: [
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'strong',
    'b',
    'em',
    'i',
    'u',
    'a',
    'ul',
    'ol',
    'li',
    'br',
    'hr',
    'blockquote',
    'div',
    'span',
    'img',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'style'],
    div: ['style'],
  },
  allowedClasses: ALLOWED_CLASSES,
  allowedStyles: {
    '*': {
      display: [/^(?:block|inline-block)$/],
      width: [CSS_LENGTHS],
      'min-width': [CSS_LENGTHS],
      'max-width': [CSS_LENGTHS],
      margin: [CSS_LENGTHS],
      padding: [CSS_LENGTHS],
      'border-radius': [CSS_LENGTHS],
      'vertical-align': [/^(?:top|middle|bottom)$/],
      'text-align': [/^(?:left|center|right)$/],
      'background-color': [/^#[\da-f]{3,8}$/i],
    },
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: { '*': stripPasteResidue },
};

// Takes already decoded HTML: decoding the result again would turn escaped text back into tags.
/**
 * @param {string} html
 * @param {string} where
 */
export function sanitizeGreenhouseHTML(html, where) {
  const sanitized = sanitizeHtml(html, SANITIZE_OPTIONS);
  if (sanitizeHtml(html, KEEP_EVERYTHING) === sanitized) return sanitized;

  throw new Error(
    `${where}에 사이트에 넣을 수 없는 내용이 있어요. 허용하지 않은 태그, 속성, 링크 주소나 스타일이 들어있어요.`,
  );
}
