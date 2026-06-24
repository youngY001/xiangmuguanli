import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api, { type ApiResponse } from '@/services/api';
import type { Workflow, WorkflowState, Project } from '../types';

export function useWorkflowData() {
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>();
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | undefined>();
  const [stateModalOpen, setStateModalOpen] = useState(false);
  const [editingState, setEditingState] = useState<WorkflowState | null>(null);
  const [transitionModalOpen, setTransitionModalOpen] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Project[]>>('/api/projects');
      return res.data.data;
    },
  });

  const { data: workflows = [], isLoading: workflowsLoading } = useQuery({
    queryKey: ['workflows', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<Workflow[]>>(
        `/api/projects/${selectedProjectId}/workflows`,
        { params: { entityType: 'task' } },
      );
      return res.data.data;
    },
    enabled: !!selectedProjectId,
  });

  const { data: currentWorkflow } = useQuery({
    queryKey: ['workflow-detail', selectedWorkflowId],
    queryFn: async () => {
      if (!selectedWorkflowId) return null;
      const res = await api.get<ApiResponse<Workflow>>(`/api/workflows/${selectedWorkflowId}`);
      return res.data.data;
    },
    enabled: !!selectedWorkflowId,
  });

  const handleProjectChange = useCallback((pid: string) => {
    setSelectedProjectId(pid);
    setSelectedWorkflowId(undefined);
  }, []);

  const saveStateMutation = useMutation({
    mutationFn: async (values: { name: string; color: string }) => {
      const workflow = currentWorkflow;
      if (!workflow) throw new Error('No workflow selected');

      let newStates: { name: string; color: string }[];
      if (editingState) {
        newStates = workflow.states.map((s) =>
          s.id === editingState.id
            ? { name: values.name, color: values.color }
            : { name: s.name, color: s.color },
        );
      } else {
        newStates = [
          ...workflow.states.map((s) => ({ name: s.name, color: s.color })),
          { name: values.name, color: values.color },
        ];
      }

      const transitions = workflow.transitions.map((t) => ({
        fromStateName: t.fromState.name,
        toStateName: t.toState.name,
      }));

      const res = await api.put<ApiResponse<Workflow>>(`/api/workflows/${workflow.id}`, {
        states: newStates,
        transitions,
      });
      return res.data.data;
    },
    onSuccess: (data) => {
      toast.success(editingState ? '状态更新成功' : '状态添加成功');
      setStateModalOpen(false);
      setEditingState(null);
      queryClient.invalidateQueries({ queryKey: ['workflow-detail', selectedWorkflowId] });
      if (data) setSelectedWorkflowId(data.id);
    },
    onError: () => toast.error('保存状态失败'),
  });

  const deleteStateMutation = useMutation({
    mutationFn: async (stateId: string) => {
      const workflow = currentWorkflow;
      if (!workflow) throw new Error('No workflow selected');

      const newStates = workflow.states
        .filter((s) => s.id !== stateId)
        .map((s) => ({ name: s.name, color: s.color }));

      const transitions = workflow.transitions
        .filter((t) => t.fromStateId !== stateId && t.toStateId !== stateId)
        .map((t) => ({ fromStateName: t.fromState.name, toStateName: t.toState.name }));

      const res = await api.put<ApiResponse<Workflow>>(`/api/workflows/${workflow.id}`, {
        states: newStates,
        transitions,
      });
      return res.data.data;
    },
    onSuccess: (data) => {
      toast.success('状态已删除');
      queryClient.invalidateQueries({ queryKey: ['workflow-detail', selectedWorkflowId] });
      if (data) setSelectedWorkflowId(data.id);
    },
    onError: () => toast.error('删除状态失败'),
  });

  const addTransitionMutation = useMutation({
    mutationFn: async (values: { fromStateId: string; toStateId: string }) => {
      const workflow = currentWorkflow;
      if (!workflow) throw new Error('No workflow selected');

      const fromState = workflow.states.find((s) => s.id === values.fromStateId)!;
      const toState = workflow.states.find((s) => s.id === values.toStateId)!;

      const transitions = workflow.transitions.map((t) => ({
        fromStateName: t.fromState.name,
        toStateName: t.toState.name,
      }));
      transitions.push({ fromStateName: fromState.name, toStateName: toState.name });

      const res = await api.put<ApiResponse<Workflow>>(`/api/workflows/${workflow.id}`, {
        transitions,
      });
      return res.data.data;
    },
    onSuccess: (data) => {
      toast.success('转换规则已添加');
      setTransitionModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['workflow-detail', selectedWorkflowId] });
      if (data) setSelectedWorkflowId(data.id);
    },
    onError: () => toast.error('添加转换失败'),
  });

  const deleteTransitionMutation = useMutation({
    mutationFn: async (transitionId: string) => {
      const workflow = currentWorkflow;
      if (!workflow) throw new Error('No workflow selected');

      const transitions = workflow.transitions
        .filter((t) => t.id !== transitionId)
        .map((t) => ({ fromStateName: t.fromState.name, toStateName: t.toState.name }));

      const states = workflow.states.map((s) => ({ name: s.name, color: s.color }));

      const res = await api.put<ApiResponse<Workflow>>(`/api/workflows/${workflow.id}`, {
        states,
        transitions,
      });
      return res.data.data;
    },
    onSuccess: (data) => {
      toast.success('转换规则已删除');
      queryClient.invalidateQueries({ queryKey: ['workflow-detail', selectedWorkflowId] });
      if (data) setSelectedWorkflowId(data.id);
    },
    onError: () => toast.error('删除转换失败'),
  });

  return {
    projects,
    workflows,
    workflowsLoading,
    currentWorkflow,
    selectedProjectId,
    selectedWorkflowId,
    stateModalOpen,
    editingState,
    transitionModalOpen,
    handleProjectChange,
    setSelectedWorkflowId,
    setStateModalOpen,
    setEditingState,
    setTransitionModalOpen,
    saveStateMutation,
    deleteStateMutation,
    addTransitionMutation,
    deleteTransitionMutation,
  };
}