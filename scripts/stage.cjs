// Include only the Windows x64 runtime, outside asar for native library loading.
const fs = require('node:fs')
for (const moduleName of ['onnxruntime-common', 'onnxruntime-node', '@huggingface/tokenizers']) {
  const from = 'node_modules/' + moduleName,
    to = 'vision/runtime/node_modules/' + moduleName
  fs.mkdirSync(to, { recursive: true })
  for (const name of ['package.json', 'dist', 'LICENSE', 'README.md']) {
    if (fs.existsSync(from + '/' + name))
      fs.cpSync(from + '/' + name, to + '/' + name, { recursive: true })
  }
}
const bin = 'onnxruntime-node/bin/napi-v6/win32/x64'
fs.cpSync('node_modules/' + bin, 'vision/runtime/node_modules/' + bin, { recursive: true })
