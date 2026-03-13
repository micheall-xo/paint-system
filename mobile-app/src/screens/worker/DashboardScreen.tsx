import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import api from '../../services/api';

interface DashboardStats {
  pendingTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  activeBatches: number;
}

export default function DashboardScreen() {
  const navigation = useNavigation();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const tasksResponse = await api.get('/worker/tasks');
      const tasks = tasksResponse.data || [];
      setStats({
        pendingTasks: tasks.filter((t: any) => t.status === 'pending').length,
        inProgressTasks: tasks.filter((t: any) => t.status === 'in_progress').length,
        completedTasks: tasks.filter((t: any) => t.status === 'completed').length,
        activeBatches: 0,
      });
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const StatCard = ({
    title,
    value,
    color,
    onPress,
  }: {
    title: string;
    value: number;
    color: string;
    onPress?: () => void;
  }) => (
    <Pressable
      style={[styles.card, { borderLeftColor: color }]}
      onPress={onPress}
    >
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={[styles.cardValue, { color }]}>{value}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Worker Dashboard</Text>
      <Text style={styles.subtitle}>Overview of your tasks and production activities</Text>

      <View style={styles.grid}>
        <StatCard
          title="Pending Tasks"
          value={stats?.pendingTasks || 0}
          color="#1976d2"
          onPress={() => navigation.navigate('Tasks' as never)}
        />
        <StatCard
          title="In Progress"
          value={stats?.inProgressTasks || 0}
          color="#ed6c02"
          onPress={() => navigation.navigate('Tasks' as never)}
        />
        <StatCard
          title="Completed"
          value={stats?.completedTasks || 0}
          color="#2e7d32"
          onPress={() => navigation.navigate('History' as never)}
        />
        <StatCard
          title="Active Batches"
          value={stats?.activeBatches || 0}
          color="#7b1fa2"
          onPress={() => navigation.navigate('Production' as never)}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.actionRow}>
          <Pressable
            style={styles.primaryButton}
            onPress={() => navigation.navigate('Tasks' as never)}
          >
            <Text style={styles.buttonText}>View My Tasks</Text>
          </Pressable>
          <Pressable
            style={styles.outlineButton}
            onPress={() => navigation.navigate('Production' as never)}
          >
            <Text style={styles.outlineText}>Create New Batch</Text>
          </Pressable>
          <Pressable
            style={styles.outlineButton}
            onPress={() => navigation.navigate('Scanner' as never)}
          >
            <Text style={styles.outlineText}>Scan NFC Tag</Text>
          </Pressable>
          <Pressable
            style={styles.outlineButton}
            onPress={() => navigation.navigate('Defects' as never)}
          >
            <Text style={styles.outlineText}>Report Defect</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  grid: {
    gap: 12,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  cardValue: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  actionRow: {
    gap: 10,
  },
  primaryButton: {
    backgroundColor: '#1976d2',
    padding: 12,
    borderRadius: 6,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: '#1976d2',
    padding: 12,
    borderRadius: 6,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    textAlign: 'center',
  },
  outlineText: {
    color: '#1976d2',
    fontWeight: '600',
    textAlign: 'center',
  },
});
