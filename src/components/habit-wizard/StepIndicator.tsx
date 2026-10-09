function StepIndicator({ step }: { readonly step: number; }): React.ReactElement {
  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {[1, 2, 3].map(s => (
        <div
          key={s}
          className={`h-1.5 rounded-full transition-all duration-300 ${
            s === step ? 'w-8' : 'w-4'
          } ${
            s <= step
              ? 'bg-ink'
              : 'bg-ink/20'
          }`}
        />
      ))}
    </div>
  );
}

export default StepIndicator;
