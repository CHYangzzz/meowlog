import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const BUILD_STAMP = Date.now().toString(36);

/**
 * 将打包后的 CSS 直接内联到 index.html，并给稳定入口 JS 加上版本查询串。
 * 这样在 GitHub Pages 连续发版时，即使 iOS Safari 命中 10 分钟 HTTP 缓存，
 * 也永远不会出现旧 HTML 请求已删除哈希 CSS/JS 导致 404 和 UI 失效的问题。
 */
function inlineCssAndCacheBustPlugin(): Plugin {
  return {
    name: 'inline-css-and-cache-bust',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset') return;
      let html = String(htmlAsset.source);

      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (fileName.endsWith('.css') && chunk.type === 'asset') {
          const cssText = String(chunk.source);
          const escapedName = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRe = new RegExp(
            `<link[^>]+href=["'](?:\\./|/)?${escapedName}["'][^>]*>`,
            'i'
          );
          if (linkRe.test(html)) {
            html = html.replace(linkRe, `<style>${cssText}</style>`);
            delete bundle[fileName];
          }
        }
      }

      html = html.replace(
        /(<script[^>]+src=["']\.\/assets\/app\.js)(["'][^>]*>)/i,
        `$1?v=${BUILD_STAMP}$2`
      );
      htmlAsset.source = html;

      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ build: BUILD_STAMP }),
      });
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __BUILD_STAMP__: JSON.stringify(BUILD_STAMP),
  },
  plugins: [react(), tailwindcss(), inlineCssAndCacheBustPlugin()],
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
