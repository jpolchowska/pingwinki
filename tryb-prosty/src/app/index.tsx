import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Heading, styles } from '../ui';

export default function Start() {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, start.content]}>
        <Text style={styles.caption}>GDAŃSK NA DZIŚ</Text>
        <Heading>Co chcesz dziś zrobić?</Heading>
        <Text style={styles.body}>Znajdź pomysł na wyjście albo przejrzyj nadchodzące wydarzenia.</Text>
        <View style={start.actions}>
          <Button label="Jestem seniorem lub seniorką" onPress={() => router.push('/czat')} />
          <Button label="Chcę prostszy widok" secondary onPress={() => router.push('/czat')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const start = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', paddingBottom: 52 },
  actions: { gap: 12, marginTop: 16 },
});
