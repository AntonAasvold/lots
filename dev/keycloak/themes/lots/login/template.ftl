<#import "field.ftl" as field>
<#import "footer.ftl" as loginFooter>
<#macro username>
  <#assign label>
    <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
  </#assign>
  <div class="lots-field lots-field--row">
    <wa-input id="kc-attempted-username" label="${label}" value="${auth.attemptedUsername}" readonly appearance="outlined"></wa-input>
    <wa-button id="reset-login" variant="neutral" appearance="outlined" href="${url.loginRestartFlowUrl}" aria-label="${msg('restartLoginTooltip')}">
      ${msg("restartLoginTooltip")}
    </wa-button>
  </div>
</#macro>

<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<!DOCTYPE html>
<html class="wa-theme-lots" lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}"</#if>>
<head>
    <meta charset="utf-8">
    <meta name="robots" content="noindex, nofollow">
    <meta name="color-scheme" content="light">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${msg("loginTitle",(realm.displayName!''))}</title>
    <link rel="icon" href="${url.resourcesPath}/img/favicon.ico" />
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <script type="module" src="${url.resourcesPath}/js/wa-boot.js"></script>
    <script type="module">
        import { startSessionPolling } from "${url.resourcesPath}/js/authChecker.js";
        startSessionPolling("${url.ssoLoginInOtherTabsUrl?no_esc}");
    </script>
    <#if authenticationSession??>
        <script type="module">
            import { checkAuthSession } from "${url.resourcesPath}/js/authChecker.js";
            checkAuthSession("${authenticationSession.authSessionIdHash}");
        </script>
    </#if>
</head>
<body class="lots-login ${bodyClass}" data-page-id="login-${pageId}">
  <div class="lots-login__shell">
    <header class="lots-login__brand" aria-label="Lots">
      <div id="kc-header-wrapper" class="lots-login__logo">${kcSanitize(msg("loginTitleHtml",(realm.displayNameHtml!'')))?no_esc}</div>
    </header>

    <main class="lots-login__card" id="kc-form">
      <div class="lots-login__header">
        <h1 id="kc-page-title"><#nested "header"></h1>
        <#if realm.internationalizationEnabled && locale.supported?size gt 1>
          <label class="lots-lang">
            <span class="lots-lang__label">${msg("languages")}</span>
            <select id="login-select-toggle" aria-label="${msg("languages")}" onchange="if (this.value) window.location.href=this.value">
              <#list locale.supported?sort_by("label") as l>
                <option value="${l.url}" ${(l.languageTag == locale.currentLanguageTag)?then('selected','')}>${l.label}</option>
              </#list>
            </select>
          </label>
        </#if>
      </div>

      <div class="lots-login__body">
        <#if auth?has_content && auth.showUsername() && !auth.showResetCredentials()>
          <@username />
        </#if>

        <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
          <wa-callout variant="${(message.type = 'error')?then('danger', (message.type = 'success')?then('success', (message.type = 'warning')?then('warning', 'brand')))}">
            ${kcSanitize(message.summary)?no_esc}
          </wa-callout>
        </#if>

        <#nested "form">

        <#if auth?has_content && auth.showTryAnotherWayLink()>
          <form id="kc-select-try-another-way-form" action="${url.loginAction}" method="post" novalidate="novalidate">
            <input type="hidden" name="tryAnotherWay" value="on"/>
            <wa-button id="try-another-way" variant="neutral" appearance="outlined"
              href="javascript:document.forms['kc-select-try-another-way-form'].requestSubmit()">
              ${kcSanitize(msg("doTryAnotherWay"))?no_esc}
            </wa-button>
          </form>
        </#if>

        <#nested "socialProviders">

        <#if displayInfo>
          <div id="kc-info" class="lots-login__info">
            <#nested "info">
          </div>
        </#if>
      </div>

      <div class="lots-login__footer">
        <@loginFooter.content/>
      </div>
    </main>
  </div>
</body>
</html>
</#macro>
