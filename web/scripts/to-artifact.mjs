// Turn build-demo/index.html (a full document) into build-demo/artifact.html:
// a fragment without <html>/<head>/<body>, as the Claude artifact host wraps the page itself.
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('build-demo/index.html', 'utf8');
const head = src.match(/<head>([\s\S]*?)<\/head>/)[1];
const body = src.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];

const title = head.match(/<title>[\s\S]*?<\/title>/)[0];
const links = head.match(/<link\b[^>]*>/g)?.filter((l) => !/rel="(preconnect|modulepreload)"/.test(l)) ?? [];
const styles = head.match(/<style\b[^>]*>[\s\S]*?<\/style>/g) ?? [];
const scripts = head.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) ?? [];

const out = [title, ...links, ...styles, ...scripts, body.trim()].join('\n');
writeFileSync('build-demo/artifact.html', out);
console.log(`artifact.html: ${out.length} chars (links ${links.length}, styles ${styles.length}, head scripts ${scripts.length})`);
