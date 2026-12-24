import { defineConfig } from 'vite';

// The shaders are written to be read, half of them prose. The page does without: in every template marked /* glsl */
// the build drops comments, indents and empty lines, and leaves the code as it is.
const quietShaders = () => ({
  name: 'quiet-shaders',
  apply: 'build',
  transform(code, id) {
    if (!id.includes('/src/') || !id.endsWith('.js') || !code.includes('/* glsl */')) return null;
    const cuts = [];
    const walk = (n, glsl) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach((c) => walk(c, glsl)); return; }
      if (n.type === 'TemplateLiteral') {
        const on = glsl || /\/\* glsl \*\/\s*$/.test(code.slice(Math.max(0, n.start - 24), n.start));
        if (on) n.quasis.forEach((q, i) => cuts.push([q.start, q.end, q.value.raw, i > 0]));
        n.expressions.forEach((e) => walk(e, on));
        return;
      }
      for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k], glsl);
    };
    walk(this.parse(code), false);
    if (!cuts.length) return null;
    cuts.sort((a, b) => b[0] - a[0]);
    for (const [from, to, raw] of cuts) {
      const lean = raw.replace(/[ \t]*\/\/[^\n]*/g, '').replace(/\n[ \t]+/g, '\n').replace(/\n{2,}/g, '\n');
      const at = code.indexOf(raw, from);
      if (at < 0 || at > to) throw new Error(`${id}: a shader is not where the parser says`);
      code = code.slice(0, at) + lean + code.slice(at + raw.length);
    }
    return { code, map: null };
  },
});

export default defineConfig({
  base: './',
  plugins: [quietShaders()],
  // where the pages of ?apart send whoever wants to read on; SOURCE= builds without the links
  define: { SOURCE: JSON.stringify(process.env.SOURCE ?? 'https://github.com/billpwchan/lantern-river') },
  server: { host: '127.0.0.1', port: 5196 },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 3000 },
});
