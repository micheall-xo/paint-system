import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
  Modal,
  Alert,
} from 'react-native';
import api from '../../services/api';

interface Task {
  id: string;
  title: string;
  description: string;
  batch_number?: string;
  product_name?: string;
  status: string;
  priority: string;
  due_date?: string;
}

export default function TasksScreen() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const response = await api.get('/worker/tasks');
      setTasks(response.data);
    } catch (error) {
      console.error('Failed to load tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartTask = async (taskId: string) => {
    setActionLoading(taskId);
    try {
      await api.put(`/worker/tasks/${taskId}/start`);
      await loadTasks();
      Alert.alert('Task started', 'Task is now in progress.');
    } catch (error: any) {
      Alert.alert('Start failed', error?.response?.data?.error || 'Failed to start task');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    setActionLoading(taskId);
    try {
      await api.put(`/worker/tasks/${taskId}/complete`);
      await loadTasks();
      Alert.alert('Task completed', 'Task marked as completed.');
    } catch (error: any) {
      Alert.alert('Complete failed', error?.response?.data?.error || 'Failed to complete task');
    } finally {
      setActionLoading(null);
    }
  };

  const openDetails = (task: Task) => {
    setSelectedTask(task);
    setViewOpen(true);
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return '#2e7d32';
      case 'in_progress':
        return '#ed6c02';
      case 'pending':
        return '#f9a825';
      default:
        return '#6b7280';
    }
  };

  const priorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return '#d32f2f';
      case 'high':
        return '#ef6c00';
      case 'medium':
        return '#1976d2';
      default:
        return '#6b7280';
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>My Tasks</Text>
      <FlatList
        data={tasks}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadTasks} />}
        renderItem={({ item }) => (
          <View style={styles.taskItem}>
            <Pressable onPress={() => openDetails(item)}>
              <Text style={styles.taskTitle}>{item.title}</Text>
            </Pressable>
            <Text style={styles.taskMeta}>
              Batch: {item.batch_number || 'N/A'} | Product: {item.product_name || 'N/A'}
            </Text>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, { backgroundColor: statusColor(item.status) }]}>
                <Text style={styles.badgeText}>{item.status}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: priorityColor(item.priority) }]}>
                <Text style={styles.badgeText}>{item.priority}</Text>
              </View>
            </View>
            {item.due_date && (
              <Text style={styles.taskMeta}>
                Due: {new Date(item.due_date).toLocaleDateString()}
              </Text>
            )}
            <View style={styles.actionRow}>
              {item.status === 'pending' && (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => handleStartTask(item.id)}
                  disabled={actionLoading === item.id}
                >
                  <Text style={styles.buttonText}>
                    {actionLoading === item.id ? 'Starting...' : 'Start'}
                  </Text>
                </Pressable>
              )}
              {item.status === 'in_progress' && (
                <Pressable
                  style={styles.successButton}
                  onPress={() => handleCompleteTask(item.id)}
                  disabled={actionLoading === item.id}
                >
                  <Text style={styles.buttonText}>
                    {actionLoading === item.id ? 'Completing...' : 'Complete'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No tasks assigned</Text>}
      />

      <Modal visible={viewOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Task Details</Text>
            {selectedTask && (
              <>
                <Text style={styles.modalText}>{selectedTask.title}</Text>
                <Text style={styles.modalMeta}>
                  Description: {selectedTask.description || 'No description'}
                </Text>
                <Text style={styles.modalMeta}>
                  Batch: {selectedTask.batch_number || 'N/A'}
                </Text>
                <Text style={styles.modalMeta}>
                  Product: {selectedTask.product_name || 'N/A'}
                </Text>
                <Text style={styles.modalMeta}>Priority: {selectedTask.priority}</Text>
                <Text style={styles.modalMeta}>Status: {selectedTask.status}</Text>
                {selectedTask.due_date && (
                  <Text style={styles.modalMeta}>
                    Due: {new Date(selectedTask.due_date).toLocaleDateString()}
                  </Text>
                )}
              </>
            )}
            <View style={styles.modalActions}>
              <Pressable style={styles.outlineButton} onPress={() => setViewOpen(false)}>
                <Text style={styles.outlineText}>Close</Text>
              </Pressable>
              {selectedTask?.status === 'pending' && (
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => {
                    handleStartTask(selectedTask.id);
                    setViewOpen(false);
                  }}
                >
                  <Text style={styles.buttonText}>Start Task</Text>
                </Pressable>
              )}
              {selectedTask?.status === 'in_progress' && (
                <Pressable
                  style={styles.successButton}
                  onPress={() => {
                    handleCompleteTask(selectedTask.id);
                    setViewOpen(false);
                  }}
                >
                  <Text style={styles.buttonText}>Complete Task</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  taskItem: {
    backgroundColor: '#f5f5f5',
    padding: 15,
    marginBottom: 10,
    borderRadius: 5,
  },
  taskTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  taskMeta: {
    fontSize: 14,
    color: '#666',
  },
  empty: {
    textAlign: 'center',
    marginTop: 50,
    color: '#999',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    textTransform: 'capitalize',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  primaryButton: {
    backgroundColor: '#1976d2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  successButton: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  modalText: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  modalMeta: {
    fontSize: 14,
    color: '#555',
    marginBottom: 6,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 15,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: '#1976d2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  outlineText: {
    color: '#1976d2',
    fontWeight: '600',
  },
});
