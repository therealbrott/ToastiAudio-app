import { execFile } from 'node:child_process';

// YouTube's player keeps its sound to itself, so for YouTube songs the left and right balance is set in Windows,
// on ToastiAudio's own entry in the volume mixer. It runs for a second when the balance changes, and never when it is centred.
const CODE = `using System; using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Devices {}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevices { int EnumAudioEndpoints(int flow, int state, out IDeviceList list); }
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDeviceList { int GetCount(out int n); int Item(int i, out IDevice d); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevice { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IManager { int A(); int B(); int GetSessionEnumerator(out ISessions s); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISessions { int GetCount(out int n); int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IControl { int A(); int B(); int C(); int D(); int E(); int F(); int G(); int H(); int I(); int J(); int K(); int GetProcessId(out uint pid); }
[Guid("1C158861-B533-4B30-B1CF-E853E51C59B8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IChannels { int GetChannelCount(out int n); int SetChannelVolume(int i, float v, ref Guid ctx); int GetChannelVolume(int i, out float v); }
public static class Balance {
  public static int Set(uint pid, float left, float right) {
    int done = 0, n; IDeviceList l; ((IDevices)new Devices()).EnumAudioEndpoints(0, 1, out l); l.GetCount(out n);
    for (int i = 0; i < n; i++) {
      IDevice d; object o; Guid id = typeof(IManager).GUID, none = Guid.Empty; ISessions s; int m;
      l.Item(i, out d); if (d.Activate(ref id, 23, IntPtr.Zero, out o) != 0) continue;
      if (((IManager)o).GetSessionEnumerator(out s) != 0) continue; s.GetCount(out m);
      for (int j = 0; j < m; j++) {
        object c; uint p; int k; if (s.GetSession(j, out c) != 0) continue;
        ((IControl)c).GetProcessId(out p); if (p != pid) continue;
        var v = (IChannels)c; v.GetChannelCount(out k); if (k < 2) continue;
        // Front, side and back pairs. The centre and the bass stay as they are.
        for (int x = 0; x < k; x++) if (k < 5 || (x != 2 && x != 3)) v.SetChannelVolume(x, x % 2 == 0 ? left : right, ref none);
        done++;
      }
    }
    return done;
  }
}`;

let last = Promise.resolve(), wanted = null;
// Gives back whether Windows had an entry to change. Only the newest request counts while one is running.
export function setBalance(pid, balance) {
  const mine = wanted = {}, b = Math.max(-1, Math.min(1, +balance || 0));
  return (last = last.then(() => (mine !== wanted || !pid ? false : new Promise((ok) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Add-Type -TypeDefinition $env:TOASTI_CODE; [Balance]::Set(${+pid}, ${Math.min(1, 1 - b)}, ${Math.min(1, 1 + b)})`],
      { env: { ...process.env, TOASTI_CODE: CODE }, windowsHide: true, timeout: 15000 }, (e, out) => ok(!e && +out > 0));
  }))));
}
