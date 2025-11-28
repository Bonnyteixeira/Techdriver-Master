export const getFormattedDateTime = (): string => {
  const date = new Date();
  
  const optionsDate: Intl.DateTimeFormatOptions = { 
    weekday: 'long', 
    day: 'numeric', 
    month: 'long', 
    year: 'numeric' 
  };
  
  const optionsTime: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit'
  };

  const datePart = date.toLocaleDateString('pt-BR', optionsDate);
  const timePart = date.toLocaleTimeString('pt-BR', optionsTime);

  // Capitalize first letter of the date string (e.g., "segunda-feira" -> "Segunda-feira")
  const capitalizedDatePart = datePart.charAt(0).toUpperCase() + datePart.slice(1);

  return `${capitalizedDatePart} — ${timePart}`;
};