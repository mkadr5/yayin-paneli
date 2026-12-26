// yayin-paneli aracının komut satırından çağırdığı build adımları. Parolalar yalnızca ortam değişkeniyle gelir, projeye yazılmaz.
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;

public static class YayinPaneli
{
    public static void Android()
    {
        PlayerSettings.bundleVersion = Al("YAYIN_VERSION");
        PlayerSettings.Android.bundleVersionCode = int.Parse(Al("YAYIN_BUILD"));
        PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.Android.targetArchitectures |= AndroidArchitecture.ARM64;
        var eski = (PlayerSettings.Android.useCustomKeystore, PlayerSettings.Android.keystoreName, PlayerSettings.Android.keyaliasName);
        PlayerSettings.Android.useCustomKeystore = true;
        PlayerSettings.Android.keystoreName = Al("YAYIN_KEYSTORE");
        PlayerSettings.Android.keystorePass = Al("YAYIN_KEYSTORE_PASS");
        PlayerSettings.Android.keyaliasName = Al("YAYIN_KEY_ALIAS");
        PlayerSettings.Android.keyaliasPass = Al("YAYIN_KEY_PASS");
        EditorUserBuildSettings.buildAppBundle = true;
#if UNITY_ANDROID && UNITY_6000_0_OR_NEWER
        // Crashlytics yerel çökmeleri bu sembollerle okur.
        UnityEditor.Android.UserBuildSettings.DebugSymbols.level = Unity.Android.Types.DebugSymbolLevel.SymbolTable;
#endif
        try { Yap(BuildTarget.Android, Al("YAYIN_OUT")); }
        finally
        {
            // Anahtarın yeri bu bilgisayara özel; projede kalmaz.
            (PlayerSettings.Android.useCustomKeystore, PlayerSettings.Android.keystoreName, PlayerSettings.Android.keyaliasName) = eski;
            AssetDatabase.SaveAssets();
        }
    }

    public static void Ios()
    {
        PlayerSettings.bundleVersion = Al("YAYIN_VERSION");
        PlayerSettings.iOS.buildNumber = Al("YAYIN_BUILD");
        Yap(BuildTarget.iOS, Al("YAYIN_OUT"));
    }

    // Yeni inen google-services.json derlemeden önce Android kaynaklarına çevrilsin. Firebase yoksa sessizce geçer.
    private static void FirebaseDosyalari()
    {
        AssetDatabase.Refresh();
        var tur = AppDomain.CurrentDomain.GetAssemblies().Select(a => a.GetType("Firebase.Editor.GenerateXmlFromGoogleServicesJson")).FirstOrDefault(t => t != null);
        var m = tur?.GetMethods(System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic).FirstOrDefault(x => x.Name == "ForceJsonUpdate");
        if (m == null) return;
        try { m.Invoke(null, m.GetParameters().Select(p => p.HasDefaultValue ? p.DefaultValue : p.ParameterType.IsValueType ? Activator.CreateInstance(p.ParameterType) : null).ToArray()); }
        catch (Exception h) { UnityEngine.Debug.LogWarning("Firebase dosyası çevrilemedi: " + h.Message); }
        AssetDatabase.Refresh();
    }

    private static string Al(string ad)
    {
        var deger = Environment.GetEnvironmentVariable(ad);
        return string.IsNullOrEmpty(deger) ? throw new BuildFailedException("Eksik değer: " + ad) : deger;
    }

    private static void Yap(BuildTarget hedef, string yol)
    {
        FirebaseDosyalari();
        Directory.CreateDirectory(Path.GetDirectoryName(yol));
        var rapor = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray(),
            locationPathName = yol, target = hedef, targetGroup = BuildPipeline.GetBuildTargetGroup(hedef)
        });
        if (rapor.summary.result != BuildResult.Succeeded) throw new BuildFailedException("Build olmadı: " + rapor.summary.totalErrors + " hata");
    }
}
