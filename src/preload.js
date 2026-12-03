// Tells the player's page it is in an app's window, which can make itself small, so the page offers the mini player.
require('electron').contextBridge.exposeInMainWorld('__noctoriumShell', true);
