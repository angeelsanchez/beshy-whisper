import { CircleAlert } from 'lucide-react';

function FormError({ message }: { readonly message: string }): React.ReactElement {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm font-medium text-ink">
      <CircleAlert className="w-[18px] h-[18px] flex-shrink-0" strokeWidth={1.5} />
      {message}
    </p>
  );
}

export default FormError;
