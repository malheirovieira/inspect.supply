using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace InspectSupply.Desktop.Services;

// Cantos levemente arredondados em todas as janelas (pedido de 02/12/2026). O WindowChrome
// sem moldura faz o Windows 11 desenhar cantos retos; aqui pedimos ao DWM o canto padrão
// (o mesmo das janelas do Windows 11). Maximizada, o próprio Windows volta ao canto reto.
// Em versões sem suporte (Windows 10) a chamada só falha e a janela fica como está.
public static class CantosJanela
{
    private const int DwmwaWindowCornerPreference = 33;
    private const int DwmwcpRound = 2;          // canto padrão do Windows 11 (~8 px); o "pequeno" (3) mal aparecia

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    // Liga em todas as janelas do app, na hora em que cada uma carrega.
    public static void Registrar() =>
        EventManager.RegisterClassHandler(typeof(Window), FrameworkElement.LoadedEvent, new RoutedEventHandler((s, _) => Arredondar((Window)s)));

    public static void Arredondar(Window janela)
    {
        var hwnd = new WindowInteropHelper(janela).Handle;
        if (hwnd == IntPtr.Zero) return;
        var preferencia = DwmwcpRound;
        try { _ = DwmSetWindowAttribute(hwnd, DwmwaWindowCornerPreference, ref preferencia, sizeof(int)); }
        catch (Exception ex) when (ex is DllNotFoundException or EntryPointNotFoundException) { }
    }
}
