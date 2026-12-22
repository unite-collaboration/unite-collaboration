import { MIN_PASSWORD_LENGTH } from "@unite/contracts";
import { LabeledInput } from "./form";

export const NewPassword = ({ label = "Password" }: { label?: string }) => (
  <LabeledInput
    label={label}
    name="newPassword"
    type="password"
    autoComplete="new-password"
    minLength={MIN_PASSWORD_LENGTH}
    maxLength={200}
    hint={`At least ${MIN_PASSWORD_LENGTH} characters. A few words in a row are good, your name is not.`}
  />
);
