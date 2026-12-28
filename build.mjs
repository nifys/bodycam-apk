// Сборка www/index.html: Three.js + весь игровой код инлайном (работает офлайн в APK).
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const tpl = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');
const three = fs.readFileSync(path.join(root, 'src/vendor/three.min.js'), 'utf8');
const gameDir = path.join(root, 'src/game');
const files = fs.readdirSync(gameDir).filter(f => f.endsWith('.js')).sort();
let game = files.map(f => '/* ---- ' + f + ' ---- */\n' + fs.readFileSync(path.join(gameDir, f), 'utf8')).join('\n');
game = '(function(){\n' + game + '\n})();';
const esc = s => s.replace(/<\/script/gi, '<\\/script');
let html = tpl.split('/*@@THREE_JS@@*/').join(esc(three)).split('/*@@GAME_JS@@*/').join(esc(game));
if (html.includes('@@THREE_JS@@') || html.includes('@@GAME_JS@@')) throw new Error('placeholder left');
fs.mkdirSync(path.join(root, 'www'), { recursive: true });
fs.writeFileSync(path.join(root, 'www/index.html'), html);
console.log('www/index.html собран:', (html.length / 1024).toFixed(0) + ' KB,', 'файлов игры:', files.length);
