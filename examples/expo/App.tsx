import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Button, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AccountOpeningView, useAccountOpening } from '@payzu/onboarding-react-native';

// In a real app the backend creates the proposal (`embed: { host: 'app' }`) and hands the `embedUrl` over an
// authenticated call. Here it is pasted by hand, to try the journey against the sandbox.
export default function App() {
  const [embedUrl, setEmbedUrl] = useState('');
  const opening = useAccountOpening({
    fetchSession: async () => ({ url: embedUrl.trim() }),
  });

  if (opening.status === 'open' && opening.viewProps) {
    return (
      <SafeAreaView style={styles.full}>
        <StatusBar style="dark" />
        <AccountOpeningView {...opening.viewProps} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.full}>
      <StatusBar style="dark" />
      <View style={styles.form}>
        <Text style={styles.title}>Abertura de conta (exemplo)</Text>
        <Text>Cole o embedUrl criado com embed.host = "app".</Text>
        <TextInput
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://…/embed/…?h=app&s=…"
          value={embedUrl}
          onChangeText={setEmbedUrl}
        />
        <Button title="Abrir conta" onPress={() => void opening.present()} disabled={embedUrl.trim() === ''} />
        <Text style={styles.status}>status: {opening.status}</Text>
        {opening.lastEvent ? <Text style={styles.status}>último evento: {opening.lastEvent.type}</Text> : null}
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
