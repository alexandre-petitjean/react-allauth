import type { AllauthError } from 'react-allauth'

/** List the errors of an allauth response under its form. */
export function FormErrors({ errors }: { errors: AllauthError[] }) {
  if (errors.length === 0) return null
  return (
    <ul className="form-errors">
      {errors.map((error, index) => (
        <li key={`${error.code}-${index}`}>
          {error.param ? `${error.param}: ` : ''}
          {error.message}
        </li>
      ))}
    </ul>
  )
}
