<#macro group name label error="" required=false>
  <div class="lots-field" id="field-${name}">
    <#nested>
    <#if error?has_content>
      <wa-callout variant="danger" id="input-error-${name}">
        <wa-icon slot="icon" name="circle-exclamation" aria-hidden="true"></wa-icon>
        ${error}
      </wa-callout>
    </#if>
  </div>
</#macro>

<#macro input name label value="" required=false autocomplete="off" fieldName=name error=kcSanitize(messagesPerField.get(fieldName))?no_esc autofocus=false>
  <@group name=name label=label error=error required=required>
    <wa-input
      id="${name}"
      name="${name}"
      label="${label}"
      value="${value}"
      type="text"
      appearance="outlined"
      autocomplete="${autocomplete}"
      <#if autofocus>autofocus</#if>
      <#if required>required</#if>
      <#if error?has_content>aria-invalid="true"</#if>
    ></wa-input>
  </@group>
</#macro>

<#macro password name label value="" required=false forgotPassword=false fieldName=name error=kcSanitize(messagesPerField.get(fieldName))?no_esc autocomplete="off" autofocus=false>
  <@group name=name label=label error=error required=required>
    <wa-input
      id="${name}"
      name="${name}"
      label="${label}"
      value="${value}"
      type="password"
      appearance="outlined"
      password-toggle
      autocomplete="${autocomplete}"
      <#if autofocus>autofocus</#if>
      <#if required>required</#if>
      <#if error?has_content>aria-invalid="true"</#if>
    ></wa-input>
    <div class="lots-field-meta">
      <#nested>
      <#if forgotPassword>
        <a class="lots-link" href="${url.loginResetCredentialsUrl}">${msg("doForgotPassword")}</a>
      </#if>
    </div>
  </@group>
</#macro>

<#macro checkbox name label value=false required=false>
  <div class="lots-field lots-field--check">
    <wa-checkbox id="${name}" name="${name}" value="on" <#if value>checked</#if> <#if required>required</#if>>
      ${label}
    </wa-checkbox>
  </div>
</#macro>
