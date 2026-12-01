import { useState, type PropsWithChildren } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

export const color = { background: '#F3F7F5', ink: '#16352E', muted: '#4C665E', brand: '#075D4D', line: '#BACFC8' };

export const examples = [
  { title: 'Warsztaty w bibliotece', time: 'Dziś, 15:00–16:00', place: 'Biblioteka, Gdańsk', price: 'Bezpłatne' },
  { title: 'Spacer z przewodnikiem', time: 'Jutro, 11:00–12:00', place: 'Park Oliwski, Gdańsk', price: '20 zł' },
];

export function Button({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondary, pressed && styles.pressed, disabled && styles.disabled]}>
      <Text style={[styles.buttonLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

export function Heading({ children }: PropsWithChildren) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

type EventCardData = (typeof examples)[number] & {
  mapQuery?: string | null;
  description?: string | null;
  sourceUrl?: string | null;
  accessibility?: string;
  placeAccessibility?: string | null;
  kind?: 'place';
};

export function EventCard({ event, recommendation = false }: { event: EventCardData; recommendation?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const mapQuery = event.mapQuery ?? (!event.sourceUrl ? event.place : null);
  const source = event.sourceUrl;
  const openLink = async (url: string, label: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Nie udało się otworzyć linku', label);
    }
  };
  return (
    <View style={styles.card}>
      {!event.sourceUrl && <Text style={styles.caption}>DANE PRZYKŁADOWE</Text>}
      <Text accessibilityRole="header" style={styles.cardTitle}>{event.title}</Text>
      <Text style={styles.body}>{event.time}</Text>
      <Text style={styles.body}>{event.place}</Text>
      <Text style={styles.cardPrice}>{event.price}</Text>
      {recommendation && mapQuery && <Button label="Pokaż na mapie" onPress={() => openLink(
        'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQuery), mapQuery,
      )} />}
      {recommendation && source && <Button label="Sprawdź u organizatora" secondary
        onPress={() => openLink(source, event.title)} />}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${expanded ? 'Ukryj szczegóły' : 'Pokaż szczegóły'}: ${event.title}`}
        onPress={() => setExpanded(!expanded)} style={styles.detailButton}>
        <Text style={styles.detailText}>{expanded ? 'Ukryj szczegóły' : 'Pokaż szczegóły'}</Text>
      </Pressable>
      {expanded && <View style={styles.details}>
        {event.description && <Text style={styles.body}>{event.description}</Text>}
        <Text style={styles.body}>{event.kind === 'place' ? 'Dostępność miejsca' : 'Dostępność wydarzenia'} · {event.accessibility ?? 'brak danych'}</Text>
        {event.placeAccessibility && <Text style={styles.body}>Dostępność miejsca · {event.placeAccessibility}</Text>}
        {!recommendation && source && <Button label={event.kind === 'place' ? 'Otwórz stronę miejsca' : 'Otwórz źródło wydarzenia'} secondary
          onPress={() => openLink(source, event.title)} />}
        {!recommendation && mapQuery && <Button label="Pokaż na mapie" secondary onPress={() => openLink(
          'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQuery), mapQuery,
        )} />}
      </View>}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  content: { padding: 20, gap: 16 },
  heading: { color: color.ink, fontSize: 32, fontWeight: '800' },
  body: { color: color.ink, fontSize: 18, lineHeight: 26 },
  caption: { color: color.brand, fontSize: 14, fontWeight: '800', letterSpacing: 0.6 },
  button: { minHeight: 56, backgroundColor: color.brand, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: color.line },
  pressed: { opacity: 0.75 },
  disabled: { backgroundColor: '#536B64' },
  buttonLabel: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  secondaryLabel: { color: color.brand },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: color.line, borderRadius: 22, padding: 17, gap: 5 },
  cardTitle: { color: color.ink, fontSize: 23, fontWeight: '800', marginBottom: 4 },
  cardPrice: { color: color.ink, fontSize: 19, fontWeight: '700' },
  detailButton: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 10 },
  detailText: { color: color.brand, fontSize: 18, fontWeight: '700', textDecorationLine: 'underline' },
  details: { gap: 8, borderTopWidth: 1, borderColor: color.line, paddingTop: 10 },
});
