import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('drrockDesktop', {
  isDesktop: true,
  version: '2.0.0',
  getAutoStart: () => ipcRenderer.invoke('desktop:get-autostart'),
  setAutoStart: (enabled: boolean) => ipcRenderer.invoke('desktop:set-autostart', enabled),
});
