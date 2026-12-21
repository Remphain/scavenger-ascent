import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(() => {
  return {
    base: './',
    define: {
      'import.meta.env.VITE_STANDALONE_SINGLEFILE': JSON.stringify('1'),
    },
    plugins: [
      react(),
      tailwindcss(),
      viteSingleFile({
        removeViteModuleLoader: true,
      }),
      {
        name: 'scavenger-standalone-html-finalize',
        enforce: 'post',
        transformIndexHtml(html: string) {
          // Strip external stylesheet/font/icon links that do not resolve when opened offline via file://
          let out = html
            .replace(/<link\b[^>]*href=["']https?:\/\/fonts\.[^"']*["'][^>]*>\s*/gi, '')
            .replace(/<link\b[^>]*rel=["']preconnect["'][^>]*>\s*/gi, '')
            .replace(/<link\b[^>]*rel=["'](?:apple-touch-icon|icon|manifest)["'][^>]*>\s*/gi, '');
          const storageShim = `<script>/*scav-storage-shim*/(function(){function mk(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}['localStorage','sessionStorage'].forEach(function(n){var ok=true;try{var s=window[n];s.setItem('__scavt','1');s.removeItem('__scavt')}catch(e){ok=false}if(!ok){try{Object.defineProperty(window,n,{value:mk(),configurable:true})}catch(e){}}});try{navigator.serviceWorker;}catch(e){try{var sw={register:function(){return Promise.reject(new Error('sw off'))},getRegistrations:function(){return Promise.resolve([])},getRegistration:function(){return Promise.resolve(undefined)},addEventListener:function(){},removeEventListener:function(){},ready:new Promise(function(){}),controller:null};Object.defineProperty(Navigator.prototype,'serviceWorker',{get:function(){return sw},configurable:true})}catch(e2){}}try{window.indexedDB}catch(e){}})();</script>`;
          // Runtime detection: default safely to standalone on file://, probe Express proxy otherwise
          const probeScript = `<script>
(function(){
  var isFile = window.location.protocol === 'file:';
  window.__SCAV_STANDALONE__ = isFile;
  if (isFile) {
    window.__SCAV_MODE_READY__ = Promise.resolve(true);
    return;
  }
  window.__SCAV_STANDALONE__ = true;
  window.__SCAV_MODE_READY__ = (function(){
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function(){ if (controller) controller.abort(); }, 1500);
    return fetch('/api/health', { method: 'HEAD', cache: 'no-store', signal: controller ? controller.signal : undefined })
      .then(function(res){
        clearTimeout(timer);
        var isStandalone = !(res && res.ok);
        window.__SCAV_STANDALONE__ = isStandalone;
        window.dispatchEvent(new CustomEvent('scav-runtime-mode-changed', { detail: { standalone: isStandalone } }));
        return isStandalone;
      })
      .catch(function(){
        clearTimeout(timer);
        window.__SCAV_STANDALONE__ = true;
        window.dispatchEvent(new CustomEvent('scav-runtime-mode-changed', { detail: { standalone: true } }));
        return true;
      });
  })();
})();
</script>`;
          out = out.replace('<head>', '<head>\n    ' + storageShim + '\n    ' + probeScript);
          return out;
        },
        closeBundle(error?: Error) {
          if (error) return;
          const rootDir = import.meta.dirname;
          const outFile = path.resolve(rootDir, 'dist-standalone', 'index.html');
          const targetFile = path.resolve(rootDir, 'public', 'SCAVENGER_Standalone_App.html');
          if (fs.existsSync(outFile)) {
            fs.mkdirSync(path.dirname(targetFile), { recursive: true });
            fs.copyFileSync(outFile, targetFile);
            fs.rmSync(path.resolve(rootDir, 'dist-standalone'), { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      outDir: 'dist-standalone',
      emptyOutDir: true,
      assetsInlineLimit: 100_000_000,
      chunkSizeWarningLimit: 10_000,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
  };
});
