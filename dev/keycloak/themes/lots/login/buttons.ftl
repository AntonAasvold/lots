<#macro actionGroup horizontal=false>
  <div class="lots-actions <#if horizontal>lots-actions--row</#if>">
    <#nested>
  </div>
</#macro>

<#macro button label id="" name="" class=[] extra...>
  <wa-button
    type="submit"
    variant="brand"
    id="${id}"
    name="${name}"
    class="lots-submit"
    <#list extra as attrName, attrVal>${attrName}="${attrVal}"</#list>
  >
    ${kcSanitize(msg(label))?no_esc}
  </wa-button>
</#macro>

<#macro buttonLink href label id="" class=[]>
  <wa-button id="${id}" href="${href}" variant="neutral" appearance="outlined" class="lots-secondary">
    ${kcSanitize(msg(label))?no_esc}
  </wa-button>
</#macro>

<#macro loginButton>
  <@actionGroup>
    <wa-button type="submit" variant="brand" id="kc-login" name="login" class="lots-submit">
      <wa-icon slot="start" name="right-to-bracket" aria-hidden="true"></wa-icon>
      ${msg("doLogIn")}
    </wa-button>
  </@actionGroup>
</#macro>
