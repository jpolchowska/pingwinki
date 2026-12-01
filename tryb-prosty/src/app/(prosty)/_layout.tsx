import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { color } from '../../ui';

export default function SimpleLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarHideOnKeyboard: true, tabBarActiveTintColor: color.brand,
      tabBarInactiveTintColor: color.muted, tabBarActiveBackgroundColor: '#DDEFE8',
      tabBarStyle: { minHeight: 68, backgroundColor: '#FFFFFF', borderTopColor: color.line },
      tabBarItemStyle: { minHeight: 56 },
    }}>
      <Tabs.Screen name="czat" options={{
        title: 'Czat',
        tabBarAccessibilityLabel: 'Czat',
        tabBarLabel: ({ color }) => <Text style={{ color, fontSize: 18, fontWeight: '700' }}>Czat</Text>,
        tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 22 }} accessibilityElementsHidden importantForAccessibility="no">◌</Text>,
      }} />
      <Tabs.Screen name="wydarzenia" options={{
        title: 'Wydarzenia',
        tabBarAccessibilityLabel: 'Wydarzenia',
        tabBarLabel: ({ color }) => <Text style={{ color, fontSize: 18, fontWeight: '700' }}>Wydarzenia</Text>,
        tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 22 }} accessibilityElementsHidden importantForAccessibility="no">▤</Text>,
      }} />
    </Tabs>
  );
}
