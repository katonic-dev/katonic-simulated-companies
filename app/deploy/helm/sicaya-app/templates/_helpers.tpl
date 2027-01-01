{{- define "sicaya-app.name" -}}
{{- .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "sicaya-app.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "sicaya-app.selectorLabels" -}}
app.kubernetes.io/name: {{ include "sicaya-app.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "sicaya-app.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
{{ include "sicaya-app.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "sicaya-app.claimName" -}}
{{- .Values.persistence.existingClaim | default (printf "%s-state" (include "sicaya-app.fullname" .)) -}}
{{- end -}}

{{/* The address people open on a hosted copy: hosted.publicUrl, or https://<ingress.host> when the ingress and its TLS are on. */}}
{{- define "sicaya-app.publicUrl" -}}
{{- if .Values.hosted.publicUrl -}}
{{- .Values.hosted.publicUrl | toString | trimSuffix "/" -}}
{{- else if and .Values.ingress.enabled .Values.ingress.host .Values.ingress.tls.enabled -}}
{{- printf "https://%s" .Values.ingress.host -}}
{{- end -}}
{{- end -}}

{{/* The secret that holds the invitation list of a hosted copy, under the key invited.txt. */}}
{{- define "sicaya-app.invitedSecret" -}}
{{- .Values.hosted.invited.existingSecret | default (printf "%s-invited" (include "sicaya-app.fullname" .)) -}}
{{- end -}}

{{/*
What the chart refuses before anything is installed. The app checks its settings again when it starts
(server/hosted.ts) and does not start when one is missing or wrong; here the mistake is caught earlier, by name.
*/}}
{{- define "sicaya-app.check" -}}
{{- if ne (int .Values.replicaCount) 1 }}
{{- fail "replicaCount must be 1: each visitor's data is held in the memory of the process and saved as one file with one writer." }}
{{- end }}
{{- range $name := list "SICAYA_TEST_VISITORS" "SICAYA_TEST_HOLDS" "SICAYA_REAL" }}
{{- if hasKey $.Values.env $name }}
{{- fail (printf "env.%s is not for a hosted copy: SICAYA_TEST_VISITORS and SICAYA_TEST_HOLDS are for the tests only (the first signs anyone in as anyone), and SICAYA_REAL is for one person on their own computer." $name) }}
{{- end }}
{{- end }}
{{- range $name := list "SICAYA_HOSTED" "SICAYA_PUBLIC_URL" "SICAYA_SESSION_SECRET" "SICAYA_SESSION_DAYS" "SICAYA_INVITED_FILE" "SICAYA_MICROSOFT_CLIENT_ID" "SICAYA_MICROSOFT_CLIENT_SECRET" "SICAYA_MICROSOFT_AUTHORITY" "SICAYA_GOOGLE_CLIENT_ID" "SICAYA_GOOGLE_CLIENT_SECRET" "SICAYA_GOOGLE_ISSUER" "SICAYA_GITHUB_CLIENT_ID" "SICAYA_GITHUB_CLIENT_SECRET" "SICAYA_GITHUB_URL" "SICAYA_GITHUB_OPEN" "SICAYA_BLOCKED_FILE" "SICAYA_LIMIT_COMPANIES" "SICAYA_LIMIT_RUNS" "SICAYA_LIMIT_CASES_A_RUN" "SICAYA_LIMIT_CASES_A_MINUTE" "SICAYA_LIMIT_BUSY_SECONDS" "SICAYA_LIMIT_DATA_MB" "SICAYA_LIMIT_OPEN_PEOPLE" }}
{{- if hasKey $.Values.env $name }}
{{- fail (printf "env.%s: the settings of a hosted copy are set under `hosted`, not under `env`. A secret written under `env` would be kept in the record of the release." $name) }}
{{- end }}
{{- end }}
{{- if and .Values.ingress.enabled (not .Values.hosted.enabled) (not .Values.ingress.openDemo) }}
{{- fail "The ingress is on and hosted.enabled is off: the app would stand at that address as one person's own copy, where nobody gets in without the one password of SICAYA_PASSWORD, and everybody who has it is the same user. Turn hosted.enabled on (invited people sign in with Microsoft, Google or GitHub), or set ingress.openDemo=true to say this is meant." }}
{{- end }}
{{- if .Values.hosted.enabled }}
{{- $h := .Values.hosted }}
{{- if hasKey .Values.env "SICAYA_PERSIST" }}
{{- fail "env.SICAYA_PERSIST is not for a hosted copy: with \"0\" nothing is saved, a restart loses everybody's data and the limits on saved data and on memory do nothing. Leave it out; whether the data outlives the pod is set with persistence.enabled." }}
{{- end }}
{{- $url := include "sicaya-app.publicUrl" . }}
{{- if not $url }}
{{- fail "hosted.publicUrl is needed: the address people open, such as https://app.example.com. It can stay empty only when the ingress is on with a host and TLS; the chart then uses https://<ingress.host>." }}
{{- end }}
{{- if not (regexMatch "^(https://[A-Za-z0-9.-]+(:[0-9]+)?|http://(localhost|127\\.0\\.0\\.1)(:[0-9]+)?)$" $url) }}
{{- fail (printf "hosted.publicUrl %q must be https and the address alone, such as https://app.example.com: no path and no question mark. Plain http is taken only for http://localhost:<port>, to try the chart through a port-forward." $url) }}
{{- end }}
{{- if and .Values.ingress.enabled .Values.ingress.host (ne $url (printf "https://%s" .Values.ingress.host)) }}
{{- fail (printf "hosted.publicUrl %q is not the address of the ingress, https://%s. The sign-in services send people back to hosted.publicUrl, so the two must be the same." $url .Values.ingress.host) }}
{{- end }}
{{- if not $h.secretName }}
{{- fail "hosted.secretName is needed: the name of a secret in this namespace with the key session-secret, and a client secret for each sign-in service (values.yaml shows the command that makes it)." }}
{{- end }}
{{- if and (not $h.microsoft.clientId) (not $h.google.clientId) (not $h.github.clientId) }}
{{- fail "A hosted copy needs a way to sign in: set hosted.microsoft.clientId, hosted.google.clientId or hosted.github.clientId, or more than one of them." }}
{{- end }}
{{- if and $h.github.url (not (regexMatch "^https://[A-Za-z0-9.-]+(:[0-9]+)?$" (toString $h.github.url))) }}
{{- fail (printf "hosted.github.url %q must be https and the address alone, such as https://github.example.com. Leave it empty for GitHub itself." (toString $h.github.url)) }}
{{- end }}
{{- if not (kindIs "bool" $h.github.open) }}
{{- fail (printf "hosted.github.open is %q. It can only be true (anyone with a GitHub account signs in with GitHub) or false (invited people only), written without quotes." (toString $h.github.open)) }}
{{- end }}
{{- if and $h.github.open (not $h.github.clientId) }}
{{- fail "hosted.github.open is true and hosted.github.clientId is empty: there is no \"Sign in with GitHub\" to open. Set hosted.github.clientId, or set hosted.github.open to false." }}
{{- end }}
{{- range $entry := $h.blocked }}
{{- /* An address is taken by the same rule as the app takes it (server/invited.ts): the letters a to z, digits and
the usual signs. An entry the app would leave out must not look blocked here. */ -}}
{{- if not (or (regexMatch "^github:[1-9][0-9]{0,15}$" (toString $entry)) (and (le (len (toString $entry)) 254) (regexMatch "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$" (toString $entry)))) }}
{{- fail (printf "hosted.blocked: %q is neither a GitHub account written \"github:\" and its number, such as \"github:4242\", nor an email address the app takes (the letters a to z, digits and the usual signs, no spaces)." (toString $entry)) }}
{{- end }}
{{- end }}
{{- range $limit := list (list "companies" 1 1000) (list "runs" 1 10000) (list "casesARun" 1 2000) (list "casesAMinute" 1 100000) (list "busySeconds" 1 60) (list "dataMb" 4 1024) (list "openPeople" 0 100000) }}
{{- $name := index $limit 0 }}
{{- $value := index $h.limits $name }}
{{- if or (not (regexMatch "^[0-9]{1,7}$" (toString $value))) (lt (int $value) (int (index $limit 1))) (gt (int $value) (int (index $limit 2))) }}
{{- fail (printf "hosted.limits.%s is %q. It is a whole number from %d to %d." $name (toString $value) (index $limit 1) (index $limit 2)) }}
{{- end }}
{{- end }}
{{- if lt (int $h.limits.casesAMinute) (int $h.limits.casesARun) }}
{{- fail (printf "hosted.limits.casesAMinute (%d) is less than hosted.limits.casesARun (%d): a run of that many cases could never start." (int $h.limits.casesAMinute) (int $h.limits.casesARun)) }}
{{- end }}
{{- if and (not $h.invited.addresses) (not $h.invited.existingSecret) }}
{{- fail "A hosted copy needs its invitation list: give the addresses under hosted.invited.addresses, or name a secret that holds the list under hosted.invited.existingSecret." }}
{{- end }}
{{- if and $h.invited.addresses $h.invited.existingSecret }}
{{- fail "hosted.invited: give the addresses or name a secret that exists, not both." }}
{{- end }}
{{- range $address := $h.invited.addresses }}
{{- if not (and (le (len (toString $address)) 254) (regexMatch "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$" (toString $address))) }}
{{- fail (printf "hosted.invited.addresses: %q is not an email address the app takes (the letters a to z, digits and the usual signs, no spaces)." (toString $address)) }}
{{- end }}
{{- end }}
{{- $days := int $h.sessionDays }}
{{- if or (lt $days 1) (gt $days 30) }}
{{- fail (printf "hosted.sessionDays is %v. It is a whole number of days from 1 to 30." $h.sessionDays) }}
{{- end }}
{{- end }}
{{- end -}}
