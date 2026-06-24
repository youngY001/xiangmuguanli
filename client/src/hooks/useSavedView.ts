import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { savedViewService, type SavedViewData, type CreateSavedViewParams } from '@/services/savedViews';

export function useSavedView(entityType: string, projectId?: string) {
  const queryClient = useQueryClient();
  const [activeViewId, setActiveViewId] = useState<string | null>(null);

  const { data: views = [] } = useQuery({
    queryKey: ['saved-views', entityType, projectId],
    queryFn: () => savedViewService.getViews(entityType, projectId),
  });

  const createMutation = useMutation({
    mutationFn: (params: Omit<CreateSavedViewParams, 'entityType'>) =>
      savedViewService.createView({ ...params, entityType }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['saved-views', entityType, projectId] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateSavedViewParams> }) =>
      savedViewService.updateView(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['saved-views', entityType, projectId] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => savedViewService.deleteView(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['saved-views', entityType, projectId] }),
  });

  const activeView = views.find(v => v.id === activeViewId) || views.find(v => v.isDefault) || null;

  const applyView = useCallback((view: SavedViewData) => {
    setActiveViewId(view.id);
  }, []);

  const saveView = useCallback((name: string, viewConfig: Record<string, unknown>, isShared = false) => {
    createMutation.mutate({ name, viewConfig, isShared, projectId });
  }, [createMutation, projectId]);

  const updateViewConfig = useCallback((id: string, viewConfig: Record<string, unknown>) => {
    updateMutation.mutate({ id, data: { viewConfig } });
  }, [updateMutation]);

  const deleteView = useCallback((id: string) => {
    deleteMutation.mutate(id);
    if (activeViewId === id) setActiveViewId(null);
  }, [deleteMutation, activeViewId]);

  return {
    views,
    activeView,
    activeViewId,
    applyView,
    saveView,
    updateViewConfig,
    deleteView,
    setActiveViewId,
  };
}
