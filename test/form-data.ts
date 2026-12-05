/** The files a form's data holds under `name`, in order; text entries are left out. */
export function fileEntries(data: FormData, name: string): File[] {
  return data.getAll(name).filter((entry) => entry instanceof File);
}
