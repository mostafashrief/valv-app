// This file must be the FIRST import in app/_layout.tsx.
// It registers the fatal error handler before any other module runs,
// so crashes during module initialization are captured.
try {
  const { ErrorUtils } = require('react-native');
  const _orig = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error: any, isFatal: boolean) => {
    console.error('[FATAL]', error?.message, error?.stack);
    if (isFatal) {
      try {
        const FileSystem = require('expo-file-system');
        const msg = `${new Date().toISOString()}\nMessage: ${error?.message}\nStack: ${error?.stack}`;
        FileSystem.writeAsStringAsync(
          FileSystem.documentDirectory + 'fatal_error.txt',
          msg
        ).finally(() => setTimeout(() => _orig?.(error, isFatal), 300));
        return;
      } catch {}
    }
    _orig?.(error, isFatal);
  });
} catch {}
