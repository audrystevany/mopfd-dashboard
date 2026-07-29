const fs = require('fs');

const content = fs.readFileSync('src/components/Widgets.tsx', 'utf8');

const regex = /export function (\w+)/g;
let match;
const functions = [];
while ((match = regex.exec(content)) !== null) {
  functions.push({ name: match[1], index: match.index });
}

console.log(functions);
