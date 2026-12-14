interface FieldErrorProps {
  errors?: string[];
  id: string;
}

/** Displays validation messages below a form field. */
export default function FieldError({ errors, id }: FieldErrorProps) {
  if (!errors?.length) return null;

  return (
    <div id={id} className="field-error" role="alert">
      {errors.map((error, index) => (
        <p key={index}>{error}</p>
      ))}
    </div>
  );
}
