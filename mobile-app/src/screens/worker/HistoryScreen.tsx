import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import api from '../../services/api';

interface WorkHistory {
  id: string;
  batch_number: string;
  product_name: string;
  quantity: number;
  production_date: string;
  status: string;
  task_title?: string;
}

export default function HistoryScreen() {
  const [history, setHistory] = useState<WorkHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchHistory();
  }, [page]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const response = await api.get(`/worker/history?page=${page}&limit=20`);
      setHistory(response.data || []);
    } catch (error) {
      console.error('Failed to fetch work history:', error);
    } finally {
      setLoading(false);
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return '#2e7d32';
      case 'completed':
        return '#0288d1';
      case 'in_progress':
        return '#ed6c02';
      default:
        return '#6b7280';
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Work History</Text>
      <Text style={styles.subtitle}>
        View your past production batches and completed tasks
      </Text>

      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.historyCard}>
            <Text style={styles.batchNumber}>{item.batch_number}</Text>
            <Text style={styles.historyMeta}>{item.product_name}</Text>
            <Text style={styles.historyMeta}>Qty: {item.quantity}</Text>
            <Text style={styles.historyMeta}>
              Production: {new Date(item.production_date).toLocaleDateString()}
            </Text>
            <View style={[styles.badge, { backgroundColor: statusColor(item.status) }]}>
              <Text style={styles.badgeText}>{item.status}</Text>
            </View>
            <Text style={styles.historyMeta}>Task: {item.task_title || 'N/A'}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No work history available</Text>}
      />

      <View style={styles.paginationRow}>
        <Pressable
          style={[styles.outlineButton, page === 1 && styles.disabledButton]}
          onPress={() => setPage((prev) => Math.max(prev - 1, 1))}
          disabled={page === 1}
        >
          <Text style={styles.outlineText}>Previous</Text>
        </Pressable>
        <Text style={styles.pageText}>Page {page}</Text>
        <Pressable
          style={styles.outlineButton}
          onPress={() => setPage((prev) => prev + 1)}
        >
          <Text style={styles.outlineText}>Next</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  historyCard: {
    backgroundColor: '#f5f5f5',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  batchNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
    fontFamily: 'monospace',
  },
  historyMeta: {
    color: '#555',
    marginBottom: 4,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginVertical: 6,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    textTransform: 'capitalize',
  },
  empty: {
    textAlign: 'center',
    marginTop: 30,
    color: '#777',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: '#1976d2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
  },
  outlineText: {
    color: '#1976d2',
    fontWeight: '600',
  },
  pageText: {
    fontSize: 14,
    color: '#555',
  },
  disabledButton: {
    opacity: 0.5,
  },
});
