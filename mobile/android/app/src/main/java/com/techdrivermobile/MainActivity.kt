package com.techdrivermobile
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle
import android.view.Window
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.fragment.app.DialogFragment
import androidx.fragment.app.Fragment
import androidx.fragment.app.FragmentManager

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    // setTheme(R.style.AppTheme);
    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
    hideSystemBars(window)
    keepSystemBarsHidden()
  }

  // Barras do sistema escondidas no lado nativo, antes do JS carregar — o
  // hideSystemUI() de App.tsx só roda depois do bundle, então a abertura
  // mostrava relógio/wi-fi/sinal/bateria. Reafirmado ao recuperar o foco
  // porque o Android devolve as barras após diálogos, teclado e retomada.
  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars(window)
  }

  override fun onResume() {
    super.onResume()
    hideSystemBars(window)
  }

  // Só foco/retomada não bastava: as barras voltavam sem troca de foco
  // (teclado abrindo, troca de tela, edge-to-edge reaplicando insets) e em
  // diálogos nativos (Alert.alert, date picker), que abrem numa Window
  // própria que não herda o "oculto" da Activity. Duas travas permanentes:
  //  1. a cada layout da Activity, se os insets dizem que alguma barra está
  //     visível (a revelação transitória por swipe reporta invisível, então
  //     não briga com o usuário), esconde de novo. Listener de layout e não
  //     setOnApplyWindowInsetsListener: o decorView já tem o do
  //     react-native-screens (InsetsObserverProxy) e só cabe um.
  //  2. todo DialogFragment (é como o RN abre Alert e os pickers) esconde as
  //     barras na própria janela ao iniciar. <Modal> do RN já copia o estado
  //     da Activity sozinho (ReactModalHostView).
  private fun keepSystemBarsHidden() {
    val decor = window.decorView
    decor.viewTreeObserver.addOnGlobalLayoutListener {
      val insets = ViewCompat.getRootWindowInsets(decor) ?: return@addOnGlobalLayoutListener
      if (insets.isVisible(WindowInsetsCompat.Type.statusBars()) ||
          insets.isVisible(WindowInsetsCompat.Type.navigationBars())) {
        hideSystemBars(window)
      }
    }

    supportFragmentManager.registerFragmentLifecycleCallbacks(
      object : FragmentManager.FragmentLifecycleCallbacks() {
        override fun onFragmentStarted(fm: FragmentManager, f: Fragment) {
          if (f is DialogFragment) f.dialog?.window?.let { hideSystemBars(it) }
        }
      },
      true,
    )
  }

  private fun hideSystemBars(target: Window) {
    val controller = WindowCompat.getInsetsController(target, target.decorView)
    controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
