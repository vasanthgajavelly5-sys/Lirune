export type AutoScrollStatus = 'inactive' | 'running' | 'paused';

declare const AutoScrollState: {
  toggleAutoScrollStatus(status: AutoScrollStatus): AutoScrollStatus;
};

export default AutoScrollState;
