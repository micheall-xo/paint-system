import * as React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/worker/DashboardScreen';
import NFCScanScreen from './src/screens/worker/NFCScanScreen';
import TasksScreen from './src/screens/worker/TasksScreen';
import ProductionScreen from './src/screens/worker/ProductionScreen';
import DefectsScreen from './src/screens/worker/DefectsScreen';
import HistoryScreen from './src/screens/worker/HistoryScreen';
import { flushOfflineQueue } from './src/services/api';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function WorkerTabs() {
  return (
    <Tab.Navigator>
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Tasks" component={TasksScreen} />
      <Tab.Screen name="Scanner" component={NFCScanScreen} />
      <Tab.Screen name="Production" component={ProductionScreen} />
      <Tab.Screen name="Defects" component={DefectsScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  React.useEffect(() => {
    const timer = setInterval(() => {
      flushOfflineQueue().catch(() => {
        // Ignore while offline.
      });
    }, 20000);

    flushOfflineQueue().catch(() => {
      // Ignore while offline.
    });

    return () => clearInterval(timer);
  }, []);

  return (
    <NavigationContainer>
      <StatusBar style="auto" />
      <Stack.Navigator initialRouteName="Login">
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        <Stack.Screen name="WorkerTabs" component={WorkerTabs} options={{ headerShown: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
