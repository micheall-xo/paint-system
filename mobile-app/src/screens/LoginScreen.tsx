import React, { useState } from 'react';
import { View, TextInput, Button, Text, StyleSheet, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigation = useNavigation();

  const handleLogin = async () => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const data = response.data;

      await AsyncStorage.setItem('accessToken', data.tokens.accessToken);
      await AsyncStorage.setItem('refreshToken', data.tokens.refreshToken);
      await AsyncStorage.setItem('user', JSON.stringify(data.user));

      if (data.user.role === 'worker') {
        (navigation as any).replace('WorkerTabs');
      } else {
        Alert.alert(
          'Unsupported Role',
          'Mobile app currently supports worker role only'
        );
      }
    } catch (error) {
      if (error instanceof Error) {
        Alert.alert('Login Failed', error.message || 'Unexpected error');
      } else {
        Alert.alert('Login Failed', 'Unexpected error');
      }
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Paint System</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />

      <TextInput
        style={styles.input}
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <Button title="Login" onPress={handleLogin} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 30,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 10,
    marginBottom: 15,
    borderRadius: 5,
  },
});
