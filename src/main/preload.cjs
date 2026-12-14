const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('opd', {
  render: (fn) => ipcRenderer.on('render', (_, job) => fn(job)),
  result: (result) => ipcRenderer.send('result', result),
  call: (name, arg) => ipcRenderer.invoke('op', name, arg),
  drag: (id, role) => ipcRenderer.send('drag', id, role),
  onlineDrag: (key, variant) => ipcRenderer.send('online-drag', key, variant),
  onDropState: (callback) => ipcRenderer.on('drop-state', (_, data) => callback(data)),
  onTransfer: (callback) => ipcRenderer.on('transfer', (_, data) => callback(data)),
  onGenerationRetry: (callback) => ipcRenderer.on('generation-retry', (_, data) => callback(data)),
  onChange: (callback) => ipcRenderer.on('changed', () => callback()),
  onDuplicateProgress: (fn) => ipcRenderer.on('duplicate-progress', (_, data) => fn(data)),
})
