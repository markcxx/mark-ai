export function LoadState({ error, reload }: { error: string; reload: () => void }) {
  if (error)
    return (
      <div className="empty" role="alert">
        {error}
        <button className="btn sm" onClick={reload}>
          重试
        </button>
      </div>
    );
  return (
    <div role="status" aria-label="正在读取" className="page-skeleton">
      <i />
      <i />
      <i />
    </div>
  );
}
