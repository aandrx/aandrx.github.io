import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) })

const config = [
  {
    // ESLint 8 skipped dot-directories such as .next by default; flat config needs them listed.
    ignores: ['.next/**', 'out/**', 'build/**', 'coverage/**', 'next-env.d.ts'],
  },
  ...compat.extends('next/core-web-vitals'),
  {
    rules: {"react/no-unescaped-entities": "off"},
  },
  {
    files: ['src/app/**/page.{ts,tsx}'],
    rules: {
        "no-restricted-syntax": [
          "error",
          {
            "selector": "NewExpression[callee.name='Image']",
            "message": "Do not construct Image in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          },
          {
            "selector": "NewExpression[callee.object.name='globalThis'][callee.property.name='Image']",
            "message": "Do not construct globalThis.Image in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          },
          {
            "selector": "NewExpression[callee.object.name='window'][callee.property.name='Image']",
            "message": "Do not construct window.Image in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          },
          {
            "selector": "NewExpression[callee.object.name='globalThis'][callee.computed=true][callee.property.value='Image']",
            "message": "Do not construct globalThis['Image'] in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          },
          {
            "selector": "NewExpression[callee.object.name='window'][callee.computed=true][callee.property.value='Image']",
            "message": "Do not construct window['Image'] in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          },
          {
            "selector": "NewExpression[callee.object.name='globalThis'][callee.computed=true][callee.property.type='TemplateLiteral'][callee.property.quasis.0.value.cooked='Image']",
            "message": "Do not construct globalThis[`Image`] in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          },
          {
            "selector": "NewExpression[callee.object.name='window'][callee.computed=true][callee.property.type='TemplateLiteral'][callee.property.quasis.0.value.cooked='Image']",
            "message": "Do not construct window[`Image`] in a route: eager dimension probing blocks the page behind loading. Use ProjectGallery with PortfolioImage and register photos in src/data/image-sources.json."
          }
        ]
      },
  },
]

export default config
