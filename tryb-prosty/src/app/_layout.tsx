import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View } from 'react-native';
import { color } from '../ui';

export default function RootLayout() {
  return <View style={layout.shell}>
    <StatusBar style="dark" />
    <View style={[layout.app, Platform.OS === 'web' && layout.web]}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.background } }} />
    </View>
  </View>;
}

const layout = StyleSheet.create({
  shell: { flex: 1, alignItems: 'center', backgroundColor: '#E1EBE7' },
  app: { flex: 1, width: '100%' },
  web: { maxWidth: 680, backgroundColor: color.background },
});
