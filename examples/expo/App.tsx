import 'react-native-get-random-values';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Button, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  AccountOpeningView,
  FaceVerificationView,
  useAccountOpening,
  useFaceVerification,
} from '@payzu/onboarding-react-native';

// In a real app the backend creates the proposal or the face authentication (`embed: { host: 'app' }`) and hands the
// link over an authenticated call. Here it is pasted by hand, to try the screens.
export default function App() {
  const [link, setLink] = useState('');
  const fetchSession = async () => ({ url: link.trim() });
  const opening = useAccountOpening({ fetchSession });
  const face = useFaceVerification({ fetchSession });
  const isEmpty = link.trim() === '';

  if (opening.status === 'open' && opening.viewProps) {
    return (
      <SafeAreaView style={styles.full}>
        <StatusBar style="dark" />
        <AccountOpeningView {...opening.viewProps} />
      </SafeAreaView>
    );
  }

  if (face.status === 'open' && face.viewProps) {
    return (
      <SafeAreaView style={styles.full}>
        <StatusBar style="dark" />
        <FaceVerificationView {...face.viewProps} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.full}>
      <StatusBar style="dark" />
      <View style={styles.form}>
        <Text style={styles.title}>Abertura de conta (exemplo)</Text>
        <Text>Cole o embedUrl ou a capture_url, com embed.host = "app".</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://…/embed/…?h=app&s=…"
          value={link}
          onChangeText={setLink}
        />
        <Button title="Abrir conta" onPress={() => void opening.present()} disabled={isEmpty} />
        <Button title="Verificar a face" onPress={() => void face.present()} disabled={isEmpty} />
        <Text style={styles.status}>
          abertura: {opening.status} · facial: {face.status}
        </Text>
        {opening.lastEvent ? (
          <Text style={styles.status}>último evento da abertura: {opening.lastEvent.type}</Text>
        ) : null}
        {face.lastEvent ? <Text style={styles.status}>último evento da facial: {face.lastEvent.type}</Text> : null}
        {opening.status === 'closed' || opening.status === 'error' ? (
          <Button title="Tentar de novo" onPress={() => void opening.retry()} />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#fff' },
  form: { flex: 1, padding: 20, gap: 12 },
  title: { fontSize: 20, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 10 },
  status: { color: '#4b5563' },
});
