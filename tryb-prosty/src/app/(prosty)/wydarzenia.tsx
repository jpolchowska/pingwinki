import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, EventCard, Heading, styles } from '../../ui';
import { eventCard, placeCard, upcomingEvents, visitPlaces } from '../../events';

export default function Events() {
  const events = upcomingEvents();
  const [showPlaces, setShowPlaces] = useState(false);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView ref={list} contentContainerStyle={styles.content}>
        <Text style={styles.caption}>GDAŃSK NA DZIŚ</Text>
        <Heading>{showPlaces ? 'Miejsca do odwiedzenia' : 'Wydarzenia'}</Heading>
        <Button label={showPlaces ? 'Wróć do wydarzeń' : 'Przejdź do miejsc'} secondary onPress={() => {
          setShowPlaces(!showPlaces);
          list.current?.scrollTo({ y: 0, animated: false });
        }} />
        {showPlaces ? <>
          <Text style={styles.body}>Godziny otwarcia i ceny sprawdzisz u organizatora.</Text>
          {visitPlaces.map(place => <EventCard key={place.id} event={placeCard(place)} />)}
        </> : <>
        <Text style={styles.body}>Dotknij „Pokaż szczegóły”, żeby sprawdzić dostępność, źródło lub adres na mapie.</Text>
        {events.length === 0 && <Text style={styles.body}>Brak nadchodzących wydarzeń w bazie.</Text>}
        {events.map(event => <EventCard key={event.id} event={eventCard(event)} />)}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}
