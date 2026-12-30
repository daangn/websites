// @ts-check

import { asHTML } from '@prismicio/helpers';
import { NodeType, parse } from 'node-html-parser';
import sanitizeHtml from 'sanitize-html';

const TEXT_ATTRIBUTES = ['dir'];

// karrot: is the app deep link scheme some documents in the shared Prismic repo link to.
const ALLOWED_SCHEMES = ['http', 'https', 'mailto', 'tel', 'karrot'];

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
    'em',
    'a',
    'ul',
    'ol',
    'li',
    'pre',
    'br',
    'span',
    'img',
    'div',
    'iframe',
  ],
  allowedAttributes: {
    p: [...TEXT_ATTRIBUTES, 'class'],
    h1: TEXT_ATTRIBUTES,
    h2: TEXT_ATTRIBUTES,
    h3: TEXT_ATTRIBUTES,
    h4: TEXT_ATTRIBUTES,
    h5: TEXT_ATTRIBUTES,
    h6: TEXT_ATTRIBUTES,
    li: TEXT_ATTRIBUTES,
    pre: TEXT_ATTRIBUTES,
    span: ['class'],
    a: ['href', 'target', 'rel'],
    img: ['src', 'srcset', 'sizes', 'width', 'height', 'alt', 'copyright', 'loading', 'decoding'],
    div: ['data-oembed', 'data-oembed-type', 'data-oembed-provider'],
    iframe: [
      'src',
      'width',
      'height',
      'title',
      'allow',
      'allowfullscreen',
      'frameborder',
      'referrerpolicy',
    ],
  },
  allowedSchemes: ALLOWED_SCHEMES,
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com'],
  allowIframeRelativeUrls: false,
};

const ALLOWED_LINK_PROTOCOLS = new Set(ALLOWED_SCHEMES.map((scheme) => `${scheme}:`));

/**
 * @param {import('node-html-parser').Node} node
 * @returns {string}
 */
function canonicalDOM(node) {
  if (node.nodeType === NodeType.TEXT_NODE) return JSON.stringify(node.text);

  const element = /** @type {import('node-html-parser').HTMLElement} */ (node);
  const attributes = Object.entries(element.attributes ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `${name}=${JSON.stringify(value)}`)
    .join(' ');

  return `<${element.rawTagName ?? ''} ${attributes}>${element.childNodes
    .map(canonicalDOM)
    .join('')}</>`;
}

/**
 * @param {unknown} value
 * @returns {value is import('@prismicio/types').RichTextField}
 */
const isRichTextField = (value) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every(
    (node) =>
      typeof node === 'object' &&
      node !== null &&
      'type' in node &&
      ('text' in node || node.type === 'image' || node.type === 'embed'),
  );

/** @param {string} url */
function isAllowedLink(url) {
  try {
    return ALLOWED_LINK_PROTOCOLS.has(new URL(url, 'https://about.daangn.com').protocol);
  } catch {
    return false;
  }
}

/**
 * @param {unknown} value
 * @param {string} path
 * @returns {string[]}
 */
function findUnsafeContent(value, path) {
  if (isRichTextField(value)) {
    const html = asHTML(value);
    return canonicalDOM(parse(html)) === canonicalDOM(parse(sanitizeHtml(html, SANITIZE_OPTIONS)))
      ? []
      : [`"${path}" 필드에 허용하지 않은 embed나 링크가 들어있어요.`];
  }

  if (Array.isArray(value))
    return value.flatMap((item, index) => findUnsafeContent(item, `${path}[${index}]`));
  if (typeof value !== 'object' || value === null) return [];

  if (
    'link_type' in value &&
    'url' in value &&
    typeof value.url === 'string' &&
    !isAllowedLink(value.url)
  )
    return [`"${path}" 링크 주소(${value.url})는 쓸 수 없어요.`];

  return Object.entries(value).flatMap(([key, child]) =>
    findUnsafeContent(child, `${path}.${key}`),
  );
}

/** @param {{ id: string; type: string; data: unknown }} doc */
export function assertSafePrismicDocument(doc) {
  const problems = findUnsafeContent(doc.data, 'data');
  if (!problems.length) return;

  throw new Error(
    `Prismic ${doc.type} 문서(${
      doc.id
    })에 사이트에 넣을 수 없는 내용이 있어요. 허용 embed: YouTube. 허용 링크: http(s), mailto, tel, karrot, 사이트 내부 경로.\n${problems
      .map((problem) => `- ${problem}`)
      .join('\n')}`,
  );
}
