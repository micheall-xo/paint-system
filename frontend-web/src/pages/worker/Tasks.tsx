import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Chip,
  IconButton,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  PlayArrow as StartIcon,
  CheckCircle as CompleteIcon,
} from '@mui/icons-material';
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

const Tasks: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [viewDialog, setViewDialog] = useState(false);

  useEffect(() => {
    fetchTasks();
  }, []);

  const fetchTasks = async () => {
    try {
      const response = await api.get('/worker/tasks');
      setTasks(response.data);
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartTask = async (taskId: string) => {
    try {
      await api.put(`/worker/tasks/${taskId}/start`);
      fetchTasks();
      alert('Task started');
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to start task');
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    try {
      await api.put(`/worker/tasks/${taskId}/complete`);
      fetchTasks();
      alert('Task completed');
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to complete task');
    }
  };

  const openViewDialog = (task: Task) => {
    setSelectedTask(task);
    setViewDialog(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'in_progress':
        return 'info';
      case 'pending':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'error';
      case 'high':
        return 'warning';
      case 'medium':
        return 'info';
      default:
        return 'default';
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        My Tasks
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        View and manage your assigned tasks
      </Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Title</TableCell>
              <TableCell>Batch</TableCell>
              <TableCell>Product</TableCell>
              <TableCell>Priority</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Due Date</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {tasks.map((task) => (
              <TableRow key={task.id}>
                <TableCell>
                  <Button
                    variant="text"
                    onClick={() => openViewDialog(task)}
                    sx={{ textTransform: 'none' }}
                  >
                    {task.title}
                  </Button>
                </TableCell>
                <TableCell>{task.batch_number || '-'}</TableCell>
                <TableCell>{task.product_name || '-'}</TableCell>
                <TableCell>
                  <Chip
                    label={task.priority}
                    size="small"
                    color={getPriorityColor(task.priority) as any}
                  />
                </TableCell>
                <TableCell>
                  <Chip
                    label={task.status}
                    size="small"
                    color={getStatusColor(task.status) as any}
                  />
                </TableCell>
                <TableCell>
                  {task.due_date ? new Date(task.due_date).toLocaleDateString() : '-'}
                </TableCell>
                <TableCell align="right">
                  {task.status === 'pending' && (
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={() => handleStartTask(task.id)}
                    >
                      <StartIcon />
                    </IconButton>
                  )}
                  {task.status === 'in_progress' && (
                    <IconButton
                      size="small"
                      color="success"
                      onClick={() => handleCompleteTask(task.id)}
                    >
                      <CompleteIcon />
                    </IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {tasks.length === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center', mt: 2 }}>
          <Typography variant="h6" color="text.secondary">
            No tasks assigned
          </Typography>
        </Paper>
      )}

      <Dialog open={viewDialog} onClose={() => setViewDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Task Details</DialogTitle>
        <DialogContent>
          {selectedTask && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="h6" gutterBottom>
                {selectedTask.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Description: {selectedTask.description || 'No description'}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Batch: {selectedTask.batch_number || 'N/A'}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Product: {selectedTask.product_name || 'N/A'}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Priority: {selectedTask.priority}
              </Typography>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Status: {selectedTask.status}
              </Typography>
              {selectedTask.due_date && (
                <Typography variant="body2" color="text.secondary">
                  Due Date: {new Date(selectedTask.due_date).toLocaleDateString()}
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialog(false)}>Close</Button>
          {selectedTask && selectedTask.status === 'pending' && (
            <Button
              variant="contained"
              startIcon={<StartIcon />}
              onClick={() => {
                handleStartTask(selectedTask.id);
                setViewDialog(false);
              }}
            >
              Start Task
            </Button>
          )}
          {selectedTask && selectedTask.status === 'in_progress' && (
            <Button
              variant="contained"
              color="success"
              startIcon={<CompleteIcon />}
              onClick={() => {
                handleCompleteTask(selectedTask.id);
                setViewDialog(false);
              }}
            >
              Complete Task
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Tasks;
