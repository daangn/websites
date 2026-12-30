// @ts-check

/**
 * @typedef {import('gatsby').GatsbyNode} GatsbyNode
 */

import { getCdnImage, replaceImageHost } from './image-utils.mjs';
import { assertSafePrismicDocument } from './prismic-safety.mjs';

/**
 * @type {GatsbyNode['onPostBootstrap']}
 */
export const onPostBootstrap = ({ getNodes }) => {
  for (const node of getNodes()) {
    if (node.internal.owner !== 'gatsby-source-prismic' || !node.raw) continue;

    assertSafePrismicDocument(/** @type {import('@prismicio/types').PrismicDocument} */ (node.raw));
  }
};

/**
 * @type {GatsbyNode['createResolvers']}
 */
export const createResolvers = ({ createResolvers }) => {
  createResolvers({
    PrismicImageField: {
      url: {
        resolve: async (source, args, ctx, info) => {
          const url = await info.originalResolver(source, args, ctx, info);
          return replaceImageHost(url);
        },
      },
      gatsbyImageData: {
        resolve: async (source, args, ctx, info) => {
          if (!source.url) return null;

          const copy = { ...source, url: replaceImageHost(source.url) };
          const image = await info.originalResolver(copy, args, ctx, info);
          return image && getCdnImage(image);
        },
      },
    },
  });
};
