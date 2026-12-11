import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {languageCatalog} from './f5-language-catalog.mjs';
import {explicitOnlyRuntime} from './f5-explicit-only-runtime.mjs';
const originalSha='f237d640d0aa49810488294e20b11373bce25684ae418d1f2034726d280e1576';
const originalKeys=["common.back", "common.close", "common.done", "common.add", "common.cancel", "common.edit", "common.share", "common.save", "common.next", "common.previous", "common.loading", "common.language", "home.myLife", "home.shared", "home.notifications", "home.myMemories", "home.subtitle", "home.timeline", "home.selectYear", "home.selectYearHelp", "home.yearHelp", "home.previousPeriod", "home.nextPeriod", "home.travel", "home.guide", "home.newMemory", "home.browseYears", "home.lifeInImages", "home.eraHelp", "home.discover", "home.examples", "home.example", "home.ownMemories", "home.myMemory", "home.memories", "home.storyFallback", "home.examplesNotice", "home.sharedTitle", "home.sharedSubtitle", "home.sharedSoon", "home.sharedDesc", "home.backLife", "home.notificationsSubtitle", "home.notificationSoon", "home.notificationDesc", "home.galleryTitle", "home.openClose", "home.viewMemory", "home.timelineAria", "home.mainNav", "home.era", "home.ownedCount", "home.ownShort", "home.empty", "home.saved", "home.noPeriods", "home.examplesUpper", "tell.title", "tell.backMemories", "tell.whichMoment", "tell.beginPhotos", "tell.addPhotos", "tell.maxPhotos", "tell.withoutPhotos", "tell.draftNote", "tell.storyStarts", "tell.givePlace", "tell.noDate", "tell.dateHelp", "tell.storyTitle", "tell.giveTitle", "tell.changeDateAria", "tell.dateRight", "tell.dateFromPhotos", "tell.changeDate", "tell.yesCorrect", "tell.when", "tell.approximateDate", "tell.precision", "tell.day", "tell.month", "tell.year", "tell.season", "tell.exampleYear", "tell.speak", "tell.write", "tell.startRecord", "tell.stopRecord", "tell.pause", "tell.resume", "tell.microphoneOff", "tell.ownWords", "tell.tellPlaceholder", "tell.publish", "tell.addTag", "tell.tagsGroup", "tell.newTag", "tell.editMemory", "tell.recorded", "tell.noTellRequired", "tell.recordAgain", "tell.tellSomething", "present.backLife", "present.title", "present.shareMemory", "present.editMemory", "present.timeline", "present.activeSpace", "present.autoListen", "present.allowAudio", "present.listen", "present.listening", "present.manage", "present.managePhotos", "present.deleteMemory", "present.savedSafe", "present.personallySaved", "present.whatShare", "present.activeReady", "present.activeMemory", "present.chooseAccess", "present.oneStory", "present.oneStoryDesc", "present.myTimeline", "present.myTimelineDesc", "present.shareSeparate", "present.photoLoading", "present.myMemory", "offline.title", "offline.message", "tell.yourStoryKicker", "tell.myPhotos", "tell.photoOverview", "tell.memories", "tell.backToMemories", "tell.share", "tell.photosProcessing", "tell.voiceSaved", "tell.ready", "tell.correctDate", "tell.chooseMonth", "tell.chooseSeason", "tell.spring", "tell.summer", "tell.autumn", "tell.winter", "tell.voice", "tell.memoryAdded", "present.tell", "present.timelineTab", "present.more", "present.back", "present.turnSoundOn", "present.audioOff", "present.audioOn", "present.pause", "present.play", "present.audioResume", "present.photoManage", "present.deleteUndo", "present.menu", "present.viewMemory", "present.photoReady", "share.recipientNoDownload", "share.validUntil", "share.hours24", "share.days7", "share.days30", "share.noEnd", "share.makeInvite", "share.defaultDays", "share.requestFirst", "share.chooseAccess", "share.innerCircle", "share.innerDesc", "share.trustedCircle", "share.trustedDesc", "share.widerCircle", "share.widerDesc", "share.circlePrivate", "share.makeTimelineInvite", "share.onlyMe", "share.invitation", "share.copyLink", "share.linkCopied", "share.copy", "share.send", "share.revoke", "tell.yourStorySubhead", "tag.add", "tag.selected", "tag.noFavorites", "tag.remove", "tag.preferencesTitle", "tag.preferencesHelp", "tag.favoritesHeading", "tag.selectedCount", "tag.makeOwn", "tag.ownExample", "tag.ownLabel", "tag.keepOld", "tag.settingsSubtitle", "tag.saveFailure", "writer.title", "writer.dialog", "writer.media", "writer.prompt", "writer.image", "writer.saveError", "tag.name.family", "tag.name.friends", "tag.name.holiday", "tag.name.childhood", "tag.name.baby", "tag.name.primarySchool", "tag.name.secondarySchool", "tag.name.work", "tag.name.love", "tag.name.children", "tag.name.birthday", "tag.name.travel", "tag.name.study", "tag.name.sport", "tag.name.hobby", "tag.name.party", "tag.name.wedding", "tag.name.home", "tag.name.moving", "tag.name.pets", "tag.name.nature", "tag.name.health", "tag.name.grandparents", "tag.name.specialMoments", "tag.name.milestones", "social.role.maker", "social.role.broer", "social.role.oom", "social.role.vriendin", "social.role.buitenstaander", "social.demo.person", "social.demo.warning", "social.demo.thread", "social.inbox.subtitle", "social.inbox.open", "social.inbox.empty", "social.inbox.invite", "social.inbox.reply", "social.inbox.comment", "social.inbox.read", "social.inbox.unread", "social.denied.title", "social.denied.text", "social.denied.back", "social.comment.placeholder", "social.comment.replyTo", "social.comment.latest", "social.comment.back", "social.comment.newOne", "social.comment.newMany", "social.comment.reply", "social.comment.countOne", "social.comment.countMany", "social.comment.ariaRoot", "social.comment.ariaDepth", "social.comment.like", "social.comment.likeAria", "social.comment.unlikeAria", "social.error.network", "social.error.access", "social.error.role", "social.error.story", "social.error.comment", "social.error.parent", "social.error.like", "social.error.likeId", "social.error.origin", "social.error.input", "social.error.db", "social.error.owner", "social.error.person", "social.error.route", "topic.family", "topic.travel", "topic.friends", "topic.special", "topic.daily", "topic.work", "topic.uncategorized", "topic.examples", "topic.testExamples", "topic.countOne", "topic.countMany", "topic.headMine", "topic.headEmpty", "topic.inspiration", "topic.noteMine", "topic.noteEmpty", "more.hub.title", "more.hub.account", "more.hub.signIn", "more.hub.contactsSection", "more.hub.people", "more.hub.peopleHint", "more.hub.sent", "more.hub.sentHint", "more.hub.received", "more.hub.receivedHint", "more.hub.accountSection", "more.hub.privacy", "more.hub.privacyHint", "more.hub.settings", "more.hub.settingsHint", "more.hub.subscription", "more.hub.subscriptionHint", "more.hub.support", "more.hub.knowledge", "more.hub.knowledgeHint", "more.nav.back", "more.nav.previous", "more.account.title", "more.account.profileSection", "more.account.profile", "more.account.profileHint", "more.account.privacySection", "more.account.discoverability", "more.account.visibilityHint", "more.account.recovery", "more.account.recoveryHint", "more.account.signOut", "more.account.signedOut", "more.account.signedOutText", "more.account.signIn", "more.account.create", "more.account.signedInAs", "more.account.profileIntro", "more.account.name", "more.account.saveName", "more.account.email", "more.account.username", "more.account.notProvided", "more.account.notSet", "more.account.change", "more.account.usernamePrivacy", "more.account.canEdit", "more.account.changeEmail", "more.account.emailUnavailable", "more.account.signInRequired", "more.account.signInProfile", "more.account.loginHint", "more.account.password", "more.account.forgot", "more.account.newAccountHint", "more.account.uniqueUsername", "more.account.repeatPassword", "more.account.haveAccount", "more.account.showPassword", "more.account.hidePassword", "more.account.loginComplete", "more.account.logoutComplete", "more.account.nameSaved", "more.privacy.title", "more.privacy.explanation", "more.privacy.findable", "more.privacy.myUsername", "more.privacy.save", "more.privacy.temporary", "more.privacy.links", "more.privacy.revokeHint", "more.privacy.saved", "more.people.find", "more.people.search", "more.people.found", "more.people.share", "more.people.empty", "more.people.findHint", "more.people.signIn", "more.sharing.select", "more.sharing.none", "more.sharing.saveFirst", "more.sharing.noPerson", "more.sharing.goBack", "more.sharing.links", "more.sharing.revoked", "more.sharing.expired", "more.sharing.revoke", "more.sharing.owned", "more.sharing.empty", "more.sharing.noneHint", "more.sharing.loginManage", "more.sharing.receivedSection", "more.sharing.noReceived", "more.sharing.receivedHint", "more.sharing.loginReceived", "more.messages.title", "more.messages.conversations", "more.messages.none", "more.messages.noneHint", "more.messages.signIn", "more.messages.thread", "more.messages.threadIntro", "more.messages.loading", "more.messages.wait", "more.messages.reply", "more.messages.write", "more.messages.send", "more.messages.sent", "more.settings.intro", "more.settings.general", "more.settings.accountHint", "more.settings.privacyHint", "more.settings.language", "more.settings.languageHint", "more.settings.accessibility", "more.settings.accessibilityHint", "more.settings.display", "more.settings.displayHint", "more.settings.storage", "more.settings.storageHint", "more.settings.audioSection", "more.settings.enableListen", "more.settings.disableListen", "more.settings.spoken", "more.settings.languagePicker", "more.settings.languageExplain", "more.settings.languageAvailable", "more.settings.accessInfo", "more.settings.accessText", "more.settings.accessLater", "more.settings.displayInfo", "more.settings.displayText", "more.settings.displayLater", "more.storage.intro", "more.storage.onDevice", "more.storage.account", "more.storage.notChecked", "more.storage.unavailable", "more.storage.checkError", "more.storage.warning", "more.storage.warningText", "more.storage.refresh", "more.subscription.title", "more.subscription.explain", "more.subscription.noCharge", "more.help.about", "more.help.privacy", "more.help.who", "more.help.knowledge", "more.help.explain", "more.help.open", "present.today", "present.ageUnit", "backup.create", "backup.restore", "backup.save", "backup.saved", "backup.choose", "backup.preview", "backup.confirmRestore", "backup.ready", "backup.notVerified", "backup.empty", "backup.conflict", "backup.restored", "backup.lastConfirmed", "backup.neverConfirmed", "backup.reminderTitle", "backup.reminderMessage", "backup.later", "backup.already", "backup.preparing", "backup.checking", "backup.intro", "backup.previewCounts", "more.messages.actorNotice", "account.birth.label", "account.birth.title", "account.birth.privacy", "account.birth.save", "account.birth.currentSaved", "account.birth.saved", "account.birth.saveFailed", "account.birth.invalid", "account.birth.signIn", "account.birth.createdPending", "account.password.minimum"];
const legacySourceGroups=[["Terug",["common.back","present.back"]],["Sluiten",["common.close"]],["Klaar",["common.done"]],["Toevoegen",["common.add"]],["Annuleren",["common.cancel"]],["Bewerken",["common.edit"]],["Delen",["common.share"]],["Opslaan",["common.save"]],["Volgende",["common.next"]],["Vorige",["common.previous"]],["Laden",["common.loading"]],["Taal",["common.language","more.settings.language"]],["Mijn leven",["home.myLife"]],["Gedeeld",["home.shared"]],["Meldingen",["home.notifications"]],["Mijn herinneringen",["home.myMemories"]],["Je mooiste momenten op één plek.",["home.subtitle"]],["Door de tijd",["home.timeline"]],["Kies een jaar",["home.selectYear"]],["Kies een jaar om je herinneringen terug te vinden.",["home.selectYearHelp"]],["Kies een jaar in je levenslijn",["home.yearHelp"]],["Vorige periode",["home.previousPeriod"]],["Volgende periode",["home.nextPeriod"]],["Reis verder door de tijd ↗",["home.travel"]],["Vrij bladeren of gericht zoeken — dezelfde herinneringen.",["home.guide"]],["Bewaar een nieuw moment",["home.newMemory"]],["Blader door je jaren",["home.browseYears"]],["Een leven in beelden",["home.lifeInImages"]],["Ontdek je jaren in beelden. Je eigen herinneringen en voorbeelden blijven apart herkenbaar.",["home.eraHelp"]],["Ontdek TALERA",["home.discover"]],["Voorbeelden",["home.examples"]],["Voorbeeldherinnering",["home.example"]],["Uit jouw herinneringen",["home.ownMemories"]],["Mijn herinnering",["home.myMemory"]],["Jouw herinneringen",["home.memories"]],["Een leven vol verhalen",["home.storyFallback"]],["Voorbeelden zijn apart herkenbaar. Je eigen herinneringen worden in deze proefversie op dit toestel bewaard.",["home.examplesNotice"]],["Gedeeld met mij",["home.sharedTitle"]],["Herinneringen van mensen die belangrijk voor je zijn.",["home.sharedSubtitle"]],["Hier komt straks jullie gedeelde verhaal.",["home.sharedSoon"]],["Contacten, uitnodigingen en ontvangen herinneringen worden nog ontwikkeld. Deze eerste versie laat zien hoe je ze straks vanzelf terugvindt.",["home.sharedDesc"]],["Terug naar mijn leven",["home.backLife"]],["Belangrijke momenten, zonder dat je steeds hoeft te zoeken.",["home.notificationsSubtitle"]],["Hier verschijnen straks je meldingen.",["home.notificationSoon"]],["Bijvoorbeeld wanneer iemand een herinnering met je deelt. Er worden in deze proefversie nog geen meldingen verzonden of opgeslagen.",["home.notificationDesc"]],["Je leven in beeld",["home.galleryTitle"]],["Herinneringenoverzicht openen of sluiten",["home.openClose"]],["Bekijk deze herinnering",["home.viewMemory"]],["Door de tijd reizen",["home.timelineAria"]],["TALERA hoofdnavigatie",["home.mainNav"]],["Jaren",["home.era"]],["eigen herinneringen",["home.ownedCount"]],["eigen",["home.ownShort"]],["nog leeg",["home.empty"]],["bewaard",["home.saved"]],["Nog geen levensjaren om te bekijken.",["home.noPeriods"]],["VOORBEELD",["home.examplesUpper"]],["Vertel jouw verhaal",["tell.title"]],["← Herinneringen",["tell.backMemories","tell.backToMemories"]],["Welk moment wil je bewaren?",["tell.whichMoment"]],["Begin met foto’s. Vertellen kan meteen, maar hoeft niet.",["tell.beginPhotos"]],["Foto’s toevoegen",["tell.addPhotos"]],["Maximaal 25 per keer",["tell.maxPhotos"]],["Vertel zonder foto’s",["tell.withoutPhotos"]],["Je herinnering blijft tijdens het maken een concept.",["tell.draftNote"]],["Jouw verhaal begint hier.",["tell.storyStarts"]],["Geef dit moment een plek",["tell.givePlace"]],["Datum nog te kiezen",["tell.noDate"]],["Je hoeft alleen in te vullen wat je nog weet. Vertellen is niet verplicht.",["tell.dateHelp"]],["Titel van je herinnering, tik om te wijzigen",["tell.storyTitle"]],["Geef dit moment een titel",["tell.giveTitle"]],["Datum van je herinnering aanpassen",["tell.changeDateAria"]],["Klopt deze datum?",["tell.dateRight"]],["Deze datum komt uit je foto’s. Is dit ook wanneer de herinnering plaatsvond?",["tell.dateFromPhotos"]],["Datum wijzigen",["tell.changeDate"]],["Ja, klopt",["tell.yesCorrect"]],["Wanneer was dit?",["tell.when"]],["Vul alleen in wat je weet. Een jaartal is voldoende.",["tell.approximateDate"]],["Hoe precies?",["tell.precision"]],["Dag",["tell.day"]],["Maand",["tell.month"]],["Jaar",["tell.year"]],["Seizoen",["tell.season"]],["Bijv. 1984",["tell.exampleYear"]],["Inspreken",["tell.speak"]],["Schrijven",["tell.write","writer.title"]],["Start opname",["tell.startRecord"]],["Stop opname",["tell.stopRecord"]],["Pauze",["tell.pause","present.pause"]],["Verder",["tell.resume"]],["De microfoon is uit. Druk op Start opname om de teller te starten.",["tell.microphoneOff"]],["Jouw eigen woorden",["tell.ownWords"]],["Wat wil je over dit moment vertellen?",["tell.tellPlaceholder","writer.prompt"]],["Op mijn tijdlijn plaatsen",["tell.publish"]],["＋ Kenmerk toevoegen",["tell.addTag"]],["Bestaande kenmerken",["tell.tagsGroup"]],["Nieuw kenmerk",["tell.newTag"]],["Herinnering bewerken",["tell.editMemory"]],["Gesproken verhaal toegevoegd",["tell.recorded","tell.voiceSaved"]],["Je hoeft dit niet in één keer af te maken.",["tell.noTellRequired"]],["Opnieuw inspreken",["tell.recordAgain"]],["Vertel iets",["tell.tellSomething"]],["Terug naar Mijn leven",["present.backLife"]],["Presentatie",["present.title"]],["Deel deze herinnering",["present.shareMemory"]],["Bewerk deze herinnering",["present.editMemory"]],["TALERA levenslijn",["present.timeline"]],["Ruimte voor actieve herinnering",["present.activeSpace"]],["Automatisch luisteren inschakelen",["present.autoListen"]],["Tik één keer om geluid toe te staan",["present.allowAudio"]],["Luister",["present.listen"]],["Luister naar het gesproken verhaal",["present.listening"]],["Herinnering beheren",["present.manage"]],["Foto’s beheren",["present.managePhotos","present.photoManage"]],["Herinnering verwijderen",["present.deleteMemory"]],["Je verhaal is veilig opgeslagen",["present.savedSafe"]],["persoonlijk bewaard",["present.personallySaved"]],["Wat wil je delen?",["present.whatShare"]],["De actieve herinnering staat al voor je klaar. Je hoeft niets opnieuw te selecteren.",["present.activeReady"]],["Actieve herinnering",["present.activeMemory"]],["Kies wat iemand mag zien",["present.chooseAccess"]],["Alleen dit verhaal",["present.oneStory"]],["Een tijdelijke, intrekbare uitnodiging zonder toegang tot andere verhalen",["present.oneStoryDesc"]],["Mijn tijdlijn",["present.myTimeline"]],["Blijvende toegang tot alleen de verhalen die jij voor die persoon openstelt",["present.myTimelineDesc"]],["Opslaan en delen blijven gescheiden. Delen verandert niets aan jouw opgeslagen verhaal.",["present.shareSeparate"]],["Foto wordt geladen…",["present.photoLoading","present.photoReady"]],["mijn herinnering",["present.myMemory"]],["TALERA offline",["offline.title"]],["Je bent offline. Probeer opnieuw wanneer je verbinding hebt.",["offline.message"]],["JOUW VERHAAL",["tell.yourStoryKicker"]],["Mijn foto’s",["tell.myPhotos"]],["Foto-overzicht",["tell.photoOverview"]],["Herinneringen",["tell.memories"]],["Deel dit verhaal",["tell.share"]],["Foto’s worden voorbereid voor snelle, scherpe weergave…",["tell.photosProcessing"]],["Klaar om te bewaren",["tell.ready"]],["Is deze datum goed?",["tell.correctDate"]],["Kies maand",["tell.chooseMonth"]],["Kies seizoen",["tell.chooseSeason"]],["Lente",["tell.spring"]],["Zomer",["tell.summer"]],["Herfst",["tell.autumn"]],["Winter",["tell.winter"]],["Gesproken verhaal",["tell.voice"]],["Herinnering opgeslagen",["tell.memoryAdded"]],["Vertellen",["present.tell"]],["Tijdlijn",["present.timelineTab"]],["Meer",["present.more"]],["Geluid inschakelen",["present.turnSoundOn"]],["Geluid uit",["present.audioOff"]],["Geluid aan",["present.audioOn"]],["Afspelen",["present.play"]],["Verder luisteren",["present.audioResume"]],["Verwijderen gebruikt een korte ongedaan-makenperiode en geen browsermelding.",["present.deleteUndo"]],["TALERA menu",["present.menu"]],["Herinnering bekijken",["present.viewMemory"]],["De ontvanger kan dit verhaal bekijken en beluisteren, maar niet downloaden of doorsturen.",["share.recipientNoDownload"]],["Hoelang blijft de uitnodiging geldig?",["share.validUntil"]],["24 uur",["share.hours24"]],["7 dagen",["share.days7"]],["30 dagen",["share.days30"]],["Geen einddatum",["share.noEnd"]],["Uitnodiging maken",["share.makeInvite"]],["Standaard 30 dagen · altijd eerder in te trekken",["share.defaultDays"]],["De ontvanger vraagt eerst toegang aan. Jij keurt die aanvraag daarna eenmalig goed.",["share.requestFirst"]],["Kies de toegang voor deze persoon",["share.chooseAccess"]],["Binnenkring",["share.innerCircle"]],["Ziet alles behalve verhalen die Alleen ik zijn",["share.innerDesc"]],["Vertrouwde kring",["share.trustedCircle"]],["Ziet Vertrouwde kring en Ruime kring",["share.trustedDesc"]],["Ruime kring",["share.widerCircle"]],["Ziet alleen jouw algemenere verhalen",["share.widerDesc"]],["Deze keuze is alleen zichtbaar voor jou. De ontvanger ziet nooit in welke kring hij of zij staat.",["share.circlePrivate"]],["Tijdlijnuitnodiging maken",["share.makeTimelineInvite"]],["Alleen ik",["share.onlyMe"]],["Uitnodiging",["share.invitation"]],["Link kopiëren",["share.copyLink"]],["Link gekopieerd",["share.linkCopied"]],["Kopiëren",["share.copy"]],["Versturen",["share.send"]],["Uitnodiging intrekken",["share.revoke"]],["Jouw verhaal",["tell.yourStorySubhead"]],["Kenmerk toevoegen",["tag.add"]],["Mijn favoriete kenmerken",["tag.selected","tag.favoritesHeading"]],["Kies eerst je favoriete kenmerken via Instellingen.",["tag.noFavorites"]],["Verwijder kenmerk",["tag.remove"]],["Mijn kenmerken",["tag.preferencesTitle"]],["Vink de kenmerken aan die je standaard wilt zien wanneer je een herinnering bewerkt.",["tag.preferencesHelp"]],["geselecteerd",["tag.selectedCount"]],["Zelf een kenmerk toevoegen",["tag.makeOwn"]],["Bijvoorbeeld: Mijn mooiste reis",["tag.ownExample"]],["Nieuw eigen kenmerk",["tag.ownLabel"]],["Bestaande herinneringen behouden hun kenmerken, ook als je ze hier uitvinkt.",["tag.keepOld"]],["Kies favoriete kenmerken en voeg eigen kenmerken toe",["tag.settingsSubtitle"]],["Kon voorkeur niet bewaren op dit toestel.",["tag.saveFailure"]],["Schrijf jouw herinnering",["writer.dialog"]],["Beelden bij deze herinnering",["writer.media"]],["Beeld",["writer.image"]],["Je tekst kon nog niet worden bewaard",["writer.saveError"]],["Familie",["tag.name.family","topic.family"]],["Vrienden",["tag.name.friends","topic.friends"]],["Vakantie",["tag.name.holiday"]],["Jeugd",["tag.name.childhood"]],["Baby",["tag.name.baby"]],["Basisschool",["tag.name.primarySchool"]],["Middelbare school",["tag.name.secondarySchool"]],["Werk",["tag.name.work"]],["Liefde",["tag.name.love"]],["Kinderen",["tag.name.children"]],["Verjaardag",["tag.name.birthday"]],["Reizen",["tag.name.travel"]],["Studie",["tag.name.study"]],["Sport",["tag.name.sport"]],["Hobby",["tag.name.hobby"]],["Feest",["tag.name.party"]],["Bruiloft",["tag.name.wedding"]],["Wonen",["tag.name.home"]],["Verhuizen",["tag.name.moving"]],["Huisdieren",["tag.name.pets"]],["Natuur",["tag.name.nature"]],["Gezondheid",["tag.name.health"]],["Grootouders",["tag.name.grandparents"]],["Bijzondere momenten",["tag.name.specialMoments","topic.special"]],["Mijlpalen",["tag.name.milestones"]],["Maker",["social.role.maker"]],["Broer",["social.role.broer"]],["Oom",["social.role.oom"]],["Vriendin",["social.role.vriendin"]],["Niet uitgenodigd",["social.role.buitenstaander"]],["Proefpersoon",["social.demo.person"]],["V25 test met fictieve personen en gedeelde testopslag. Er zijn nog geen echte accounts aangesloten.",["social.demo.warning"]],["V25 proef · gedeeld gesprek met fictieve deelnemers",["social.demo.thread"]],["Uitnodigingen, reacties en antwoorden op één plek.",["social.inbox.subtitle"]],["Open het voorbeeldverhaal",["social.inbox.open"]],["Geen meldingen.",["social.inbox.empty"]],["{actor} deelt een herinnering met jou",["social.inbox.invite"]],["{actor} antwoordde op jouw reactie",["social.inbox.reply"]],["{actor} heeft gereageerd",["social.inbox.comment"]],["Gelezen",["social.inbox.read"]],["Nieuw",["social.inbox.unread"]],["Geen toegang",["social.denied.title"]],["Dit gedeelde verhaal is niet beschikbaar voor deze testpersoon.",["social.denied.text"]],["Terug naar Meldingen",["social.denied.back"]],["Schrijf een reactie…",["social.comment.placeholder","more.messages.write"]],["Antwoord aan {actor}",["social.comment.replyTo"]],["Nieuwste reacties ↓",["social.comment.latest"]],["Terug naar gelezen plek",["social.comment.back"]],["1 nieuwe reactie ↓",["social.comment.newOne"]],["{count} nieuwe reacties ↓",["social.comment.newMany"]],["Beantwoorden",["social.comment.reply"]],["1 reactie",["social.comment.countOne"]],["{count} reacties",["social.comment.countMany"]],["Reactie van {actor}",["social.comment.ariaRoot"]],["Antwoord niveau {depth} van {actor}",["social.comment.ariaDepth"]],["Leuk",["social.comment.like"]],["Hartje geven aan reactie van {actor}",["social.comment.likeAria"]],["Hartje verwijderen bij reactie van {actor}",["social.comment.unlikeAria"]],["Netwerkfout",["social.error.network"]],["Geen toegang tot dit gedeelde verhaal",["social.error.access"]],["Geen testrol",["social.error.role"]],["Dit verhaal is niet gedeeld",["social.error.story"]],["Reactie ongeldig (maximaal 500 tekens)",["social.error.comment"]],["Antwoord hoort niet bij dit verhaal",["social.error.parent"]],["Reactie hoort niet bij deze herinnering",["social.error.like"]],["Ongeldige reactie",["social.error.likeId"]],["Onjuiste origin",["social.error.origin"]],["Ongeldige invoer",["social.error.input"]],["Testopslag ontbreekt",["social.error.db"]],["Alleen de maker kan toegang wijzigen",["social.error.owner"]],["Onbekende deelnemer",["social.error.person"]],["Onbekende route",["social.error.route"]],["Reizen & vakanties",["topic.travel"]],["Het gewone leven",["topic.daily"]],["Werk & passies",["topic.work"]],["Nog in te delen",["topic.uncategorized"]],["voorbeelden",["topic.examples"]],["testvoorbeelden",["topic.testExamples"]],["{count} herinnering",["topic.countOne"]],["{count} herinneringen",["topic.countMany"]],["Jouw leven in thema’s",["topic.headMine"]],["Waar wil je beginnen?",["topic.headEmpty"]],["Inspiratie",["topic.inspiration"]],["Tik op een onderwerp en swipe direct door die herinneringen.",["topic.noteMine"]],["Kies een onderwerp en swipe direct door de bijbehorende voorbeelden.",["topic.noteEmpty"]],["Mijn TALERA",["more.hub.title"]],["Mijn TALERA-account",["more.hub.account"]],["Account aanmaken of aanmelden",["more.hub.signIn"]],["Contacten en delen",["more.hub.contactsSection"]],["Mijn mensen",["more.hub.people"]],["Mensen zoeken en uitnodigen",["more.hub.peopleHint"]],["Door mij gedeeld",["more.hub.sent"]],["Beheer gedeelde herinneringen",["more.hub.sentHint"]],["Met mij gedeeld",["more.hub.received"]],["Herinneringen die anderen delen",["more.hub.receivedHint"]],["Account en voorkeuren",["more.hub.accountSection"]],["Privacy en beveiliging",["more.hub.privacy"]],["Vindbaarheid en accountprivacy",["more.hub.privacyHint"]],["Instellingen",["more.hub.settings"]],["Taal, toegankelijkheid en weergave",["more.hub.settingsHint"]],["Mijn abonnement",["more.hub.subscription"]],["Nog niet beschikbaar",["more.hub.subscriptionHint"]],["Ondersteuning",["more.hub.support"]],["Kennisbank en hulp",["more.hub.knowledge"]],["Antwoorden over TALERA en je account",["more.hub.knowledgeHint"]],["Terug naar Mijn TALERA",["more.nav.back"]],["Terug naar vorig menu",["more.nav.previous"]],["Mijn account",["more.account.title"]],["Mijn profiel",["more.account.profileSection"]],["Mijn profielgegevens",["more.account.profile"]],["Naam, e-mailadres en gebruikersnaam",["more.account.profileHint"]],["Account en privacy",["more.account.privacySection"]],["Mijn vindbaarheid",["more.account.discoverability"]],["Alleen zichtbaar als jij dat kiest",["more.account.visibilityHint"]],["Wachtwoord herstellen",["more.account.recovery"]],["Herstelmail nog niet aangesloten",["more.account.recoveryHint"]],["Uitloggen",["more.account.signOut"]],["Niet aangemeld",["more.account.signedOut"]],["Meld je aan om je TALERA-account te beheren.",["more.account.signedOutText"]],["Aanmelden",["more.account.signIn"]],["Account aanmaken",["more.account.create"]],["Aangemeld als ",["more.account.signedInAs"]],["Dit zijn de gegevens van jouw ingelogde TALERA-account.",["more.account.profileIntro"]],["Naam",["more.account.name"]],["Naam opslaan",["more.account.saveName"]],["E-mailadres",["more.account.email"]],["Gebruikersnaam",["more.account.username"]],["Niet ingevuld",["more.account.notProvided"]],["Nog niet ingesteld",["more.account.notSet"]],["Aanpassen",["more.account.change"]],["Gebruikersnaam en vindbaarheid",["more.account.usernamePrivacy"]],["Deze gegevens kun je al wijzigen",["more.account.canEdit"]],["E-mailadres wijzigen",["more.account.changeEmail"]],["Nog niet mogelijk. Hiervoor moet eerst veilige bevestiging per e-mail beschikbaar zijn.",["more.account.emailUnavailable"]],["Aanmelden nodig",["more.account.signInRequired"]],["Meld je aan om je eigen profielgegevens te bekijken.",["more.account.signInProfile"]],["Gebruik je bestaande TALERA-account.",["more.account.loginHint"]],["Wachtwoord",["more.account.password"]],["Wachtwoord vergeten?",["more.account.forgot"]],["Eén TALERA-account voor je herinneringen en contacten.",["more.account.newAccountHint"]],["Unieke gebruikersnaam",["more.account.uniqueUsername"]],["Wachtwoord herhalen",["more.account.repeatPassword"]],["Ik heb al een account",["more.account.haveAccount"]],["Toon wachtwoord",["more.account.showPassword"]],["Verberg wachtwoord",["more.account.hidePassword"]],["Je bent aangemeld.",["more.account.loginComplete"]],["Je bent uitgelogd.",["more.account.logoutComplete"]],["Naam opgeslagen.",["more.account.nameSaved"]],["Vindbaarheid",["more.privacy.title"]],["Andere TALERA-gebruikers kunnen je uitsluitend zoeken als je dit inschakelt.",["more.privacy.explanation"]],["Vindbaar binnen TALERA",["more.privacy.findable"]],["Mijn gebruikersnaam",["more.privacy.myUsername"]],["Privacykeuzes opslaan",["more.privacy.save"]],["Tijdelijke toegang",["more.privacy.temporary"]],["Mijn deellinks",["more.privacy.links"]],["Bekijk en beëindig WhatsApp-deellinks",["more.privacy.revokeHint"]],["Je privacykeuzes zijn opgeslagen.",["more.privacy.saved"]],["Zoek binnen TALERA",["more.people.find"]],["Zoeken",["more.people.search"]],["Gevonden mensen",["more.people.found"]],["Deel herinnering",["more.people.share"]],["Geen vindbare mensen gevonden.",["more.people.empty"]],["Alleen mensen die zelf vindbaarheid hebben aangezet, verschijnen bij het zoeken.",["more.people.findHint"]],["Meld je aan om mensen op TALERA te vinden.",["more.people.signIn"]],["Kies een herinnering",["more.sharing.select"]],["Geen opgeslagen herinneringen",["more.sharing.none"]],["Sla eerst een herinnering op in je TALERA-account.",["more.sharing.saveFirst"]],["Geen persoon geselecteerd",["more.sharing.noPerson"]],["Ga terug naar Mijn mensen.",["more.sharing.goBack"]],["WhatsApp-deellinks",["more.sharing.links"]],["Ingetrokken",["more.sharing.revoked"]],["Verlopen",["more.sharing.expired"]],["Intrekken",["more.sharing.revoke"]],["Rechtstreeks met TALERA-gebruikers",["more.sharing.owned"]],["Nog niets gedeeld",["more.sharing.empty"]],["Deellinks en herinneringen die je met TALERA-gebruikers deelt verschijnen hier.",["more.sharing.noneHint"]],["Meld je aan om gedeelde herinneringen te beheren.",["more.sharing.loginManage"]],["Ontvangen herinneringen",["more.sharing.receivedSection"]],["Nog niets met je gedeeld",["more.sharing.noReceived"]],["Herinneringen die TALERA-gebruikers rechtstreeks met jou delen verschijnen hier.",["more.sharing.receivedHint"]],["Meld je aan om ontvangen herinneringen te openen.",["more.sharing.loginReceived"]],["Berichten",["more.messages.title"]],["Gesprekken",["more.messages.conversations"]],["Geen nieuwe gesprekken",["more.messages.none"]],["Reacties en berichten bij jouw herinneringen verschijnen hier.",["more.messages.noneHint"]],["Meld je aan om je berichten te bekijken.",["more.messages.signIn"]],["Gesprek",["more.messages.thread"]],["Reacties en berichten bij deze herinnering.",["more.messages.threadIntro"]],["Gesprek laden",["more.messages.loading"]],["Even wachten…",["more.messages.wait"]],["Reageren",["more.messages.reply"]],["Verzenden",["more.messages.send"]],["Reactie verstuurd.",["more.messages.sent"]],["Je account en de algemene werking van TALERA.",["more.settings.intro"]],["Algemeen",["more.settings.general"]],["Accountgegevens en aanmelden",["more.settings.accountHint"]],["Vindbaarheid en persoonlijke toegang",["more.settings.privacyHint"]],["Nederlands",["more.settings.languageHint"]],["Toegankelijkheid",["more.settings.accessibility"]],["Binnenkort: extra lees- en bedieningsopties",["more.settings.accessibilityHint"]],["Weergave",["more.settings.display"]],["Binnenkort: persoonlijke weergavevoorkeuren",["more.settings.displayHint"]],["Opslag en back-up",["more.settings.storage"]],["Lokale back-up en herstel",["more.settings.storageHint"]],["Geluid en afspelen",["more.settings.audioSection"]],["Luisteren inschakelen",["more.settings.enableListen"]],["Luisteren uitschakelen",["more.settings.disableListen"]],["Gesproken herinneringen",["more.settings.spoken"]],["Taalkeuze",["more.settings.languagePicker"]],["Kies de taal voor de TALERA-app. Je eigen verhalen blijven in de oorspronkelijke taal.",["more.settings.languageExplain"]],["Selecteer taal",["more.settings.languageAvailable"]],["Leesbaarheid en bediening",["more.settings.accessInfo"]],["TALERA volgt op dit moment de toegankelijkheidsvoorkeuren van je apparaat waar dat mogelijk is.",["more.settings.accessText"]],["Er worden hier nog geen aparte instellingen bewaard.",["more.settings.accessLater"]],["Presentatie en beweging",["more.settings.displayInfo"]],["De huidige instellingen voor beeld, swipen en het verdwijnen van de sociale balk blijven behouden.",["more.settings.displayText"]],["Er is nog geen afzonderlijk profiel met weergavevoorkeuren actief.",["more.settings.displayLater"]],["Controle voor deze browser en jouw TALERA-account.",["more.storage.intro"]],["Op dit toestel",["more.storage.onDevice"]],["In mijn TALERA-account",["more.storage.account"]],["Nog niet gecontroleerd",["more.storage.notChecked"]],["Nog niet gecontroleerd of niet beschikbaar",["more.storage.unavailable"]],["Controle niet volledig",["more.storage.checkError"]],["Let op",["more.storage.warning"]],["Je Free-herinneringen staan lokaal op dit toestel. Maak hieronder zelf een aparte back-up via Bestanden en herstel die indien nodig. TALERA uploadt deze lokale back-up niet. Controleer zelf of het bestand echt buiten de browser is bewaard.",["more.storage.warningText"]],["Opnieuw controleren",["more.storage.refresh"]],["Abonnement nog niet aangesloten",["more.subscription.title"]],["Je TALERA-account werkt al. Het overzicht van pakketten en betalingen wordt later gekoppeld.",["more.subscription.explain"]],["Je kunt blijven werken met je huidige account. Er wordt hier niets in rekening gebracht.",["more.subscription.noCharge"]],["Over TALERA",["more.help.about"]],["Privacy en toegang",["more.help.privacy"]],["Wie kan jouw herinneringen bekijken?",["more.help.who"]],["Kennisbank",["more.help.knowledge"]],["Antwoorden over herinneringen, delen, je account en privacy. Vanuit de pagina kom je terug naar dit menu.",["more.help.explain"]],["Open de kennisbank",["more.help.open"]],["vandaag",["present.today"]],["jaar",["present.ageUnit"]],["Back-up maken",["backup.create"]],["Back-up herstellen",["backup.restore"]],["Bewaar in Bestanden",["backup.save"]],["Ik heb het bestand bewaard",["backup.saved"]],["Kies een back-upbestand",["backup.choose"]],["Herstel controleren",["backup.preview"]],["Herstel bevestigen",["backup.confirmRestore"]],["De back-up is voorbereid. Bewaar het bestand nu buiten je browser, bijvoorbeeld in Bestanden. Controleer zelf of het daar staat.",["backup.ready"]],["De back-up is niet automatisch gecontroleerd in Bestanden.",["backup.notVerified"]],["Geen herinneringen om op te slaan.",["backup.empty"]],["Er bestaan afwijkende herinneringen of bestanden. TALERA overschrijft niets.",["backup.conflict"]],["Herstel voltooid. Open de presentatie opnieuw.",["backup.restored"]],["Laatst door jou bevestigde back-up",["backup.lastConfirmed"]],["Nog niet bevestigd",["backup.neverConfirmed"]],["Zijn je herinneringen veilig bewaard?",["backup.reminderTitle"]],["Heb je deze maand een reservekopie van je Free-herinneringen gemaakt?",["backup.reminderMessage"]],["Later",["backup.later"]],["Al gedaan",["backup.already"]],["Back-up voorbereiden…",["backup.preparing"]],["Gegevens en mediabestanden controleren…",["backup.checking"]],["Je Free-herinneringen blijven op je eigen toestel. Bewaar zelf een reservekopie buiten de browser, bijvoorbeeld via Bestanden. Er wordt niets automatisch geüpload.",["backup.intro"]],["%new% nieuwe, %existing% al bestaande herinneringen; %files% nieuwe mediabestanden.",["backup.previewCounts"]],["{actor} reageerde op de herinnering van {owner}",["more.messages.actorNotice"]],["Geboortedatum",["account.birth.label"]],["Mijn geboortedatum",["account.birth.title"]],["Alleen voor je eigen tijdlijnen. Niet zichtbaar voor andere gebruikers.",["account.birth.privacy"]],["Geboortedatum bewaren",["account.birth.save"]],["Geboortedatum opgeslagen bij je account.",["account.birth.currentSaved"]],["Geboortedatum bewaard. Open de tijdlijnen opnieuw om de nieuwe begindatum te zien.",["account.birth.saved"]],["De geboortedatum kon niet worden opgeslagen. Probeer het opnieuw.",["account.birth.saveFailed"]],["Vul een geldige geboortedatum in.",["account.birth.invalid"]],["Meld je aan bij TALERA.",["account.birth.signIn"]],["Je account is aangemaakt. De geboortedatum is nog niet opgeslagen; vul deze in bij Mijn account.",["account.birth.createdPending"]],["Wachtwoord (minimaal 8 tekens)",["account.password.minimum"]]];
// Immutable matching metadata for the hash-pinned legacy source, NOT an editable language pack.
// Keep old source recognition stable when Dutch catalog wording changes. Remove each group as its concrete positions migrate.
export function legacySourceEntries(){return legacySourceGroups.map(([source,keys])=>[source,keys[0]])}
const positions={
 "/mijn-leven": [
  ["text","<a href=\"/\" id=\"navMine\" aria-current=\"page\" data-i18n=\"home.myLife\"><svg viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"7\" r=\"3.2\"/><path d=\"M5.5 20c0-4 2.5-6 6.5-6s6.5 2 6.5 6\"/></svg>","Mijn leven","home.myLife","core.home.mineNavText"],
  ["text","<a href=\"/gedeeld\" id=\"navShared\" data-i18n=\"home.shared\"><svg viewBox=\"0 0 24 24\"><path d=\"M20.8 5.4c-2.2-2.1-5.8-1.5-8.8 1.9-3-3.4-6.6-4-8.8-1.9-2.1 2.1-1.7 5.8.7 8.3L12 21l8.1-7.3c2.4-2.5 2.8-6.2.7-8.3Z\"/></svg>","Gedeeld","home.shared","core.home.sharedNavText"],
  ["text","<a href=\"/meldingen\" id=\"navNotifications\" data-i18n=\"home.notifications\"><svg viewBox=\"0 0 24 24\"><path d=\"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4\"/></svg>","Meldingen","home.notifications","core.home.notificationsNavText"],
  [
   "aria-label",
   "<section class=\"hero\" aria-label=\"Je leven in beeld\" data-i18n-aria-label=\"home.galleryTitle\">",
   "",
   "home.galleryTitle",
   "core.home.heroAria"
  ],
  [
   "aria-label",
   "<section class=\"life-sheet\" id=\"sheet\" aria-label=\"Mijn leven\">",
   "",
   "home.myLife",
   "core.home.sheetAria"
  ],
  [
   "aria-label",
   "<button class=\"sheet-handle\" id=\"sheetHandle\" aria-label=\"Herinneringenoverzicht openen of sluiten\" data-i18n-aria-label=\"home.openClose\" aria-expanded=\"false\">",
   "",
   "home.openClose",
   "core.home.sheetHandleAria"
  ],
  [
   "text",
   "<h1 class=\"sheet-title\" data-i18n=\"home.myLife\">",
   "Mijn leven",
   "home.myLife",
   "core.home.sheetHeading"
  ],
  [
   "text",
   "<p class=\"sheet-sub\" data-i18n=\"home.subtitle\">",
   "Je mooiste momenten op één plek.",
   "home.subtitle",
   "core.home.sheetSubtitle"
  ],
  [
   "aria-label",
   "<section id=\"v17-timebox\" aria-label=\"Door de tijd reizen\">",
   "",
   "home.timelineAria",
   "core.home.timelineAria"
  ],
  [
   "text",
   "<strong data-i18n=\"home.timeline\">",
   "Door de tijd",
   "home.timeline",
   "core.home.timelineHeading"
  ],
  [
   "aria-label",
   "<button id=\"v17-prev\" class=\"v17-arrow\" type=\"button\" aria-label=\"Vorige periode\">",
   "",
   "home.previousPeriod",
   "core.home.prevAria"
  ],
  [
   "aria-label",
   "<button id=\"v17-next\" class=\"v17-arrow\" type=\"button\" aria-label=\"Volgende periode\">",
   "",
   "home.nextPeriod",
   "core.home.nextAria"
  ],
  [
   "aria-label",
   "<input id=\"v17-year-slider\" aria-label=\"Kies een jaar in je levenslijn\" data-i18n-aria-label=\"home.yearHelp\" type=\"range\" min=\"1976\" max=\"2026\" value=\"1995\" step=\"1\">",
   "",
   "home.yearHelp",
   "core.home.yearSliderAria"
  ],
  [
   "text",
   "<a class=\"v17-viewyear\" id=\"v17-go-year\" href=\"/present\">",
   "Reis verder door de tijd ↗",
   "home.travel",
   "core.home.travelLink"
  ],
  [
   "text",
   "<p class=\"v17-guide\">",
   "Vrij bladeren of gericht zoeken — dezelfde herinneringen.",
   "home.guide",
   "core.home.guide"
  ],
  [
   "text",
   "<span data-i18n=\"home.newMemory\">",
   "Bewaar een nieuw moment",
   "home.newMemory",
   "core.home.newMemory"
  ],
  [
   "aria-label",
   "<section id=\"v18-phases\" class=\"v18-eras\" aria-label=\"Blader door je levensfases\">",
   "",
   "core.home.lifePhasesAria",
   "core.home.lifePhasesAria"
  ],
  [
   "text",
   "<strong data-i18n=\"home.browseYears\">",
   "Blader door je jaren",
   "home.browseYears",
   "core.home.browseHeading"
  ],
  [
   "text",
   "<span data-i18n=\"home.lifeInImages\">",
   "Een leven in beelden",
   "home.lifeInImages",
   "core.home.browseSubtitle"
  ],
  [
   "text",
   "<p class=\"v18-era-note\">",
   "Ontdek je jaren in beelden. Je eigen herinneringen en voorbeelden blijven apart herkenbaar.",
   "home.eraHelp",
   "core.home.eraHelp"
  ],
  [
   "text",
   "<h2 data-i18n=\"home.myMemories\">",
   "Mijn herinneringen",
   "home.myMemories",
   "core.home.myMemoriesHeading"
  ],
  [
   "text",
   "<h2 data-i18n=\"home.discover\">",
   "Ontdek TALERA",
   "home.discover",
   "core.home.discoverHeading"
  ],
  [
   "text",
   "<h1 class=\"sheet-title\" data-i18n=\"home.sharedTitle\">",
   "Gedeeld met mij",
   "home.sharedTitle",
   "core.home.sharedHeading"
  ],
  [
   "text",
   "<p class=\"sheet-sub\">",
   "Herinneringen van mensen die belangrijk voor je zijn.",
   "home.sharedSubtitle",
   "core.home.sharedSubtitle"
  ],
  [
   "text",
   "<strong>",
   "Hier komt straks jullie gedeelde verhaal.",
   "home.sharedSoon",
   "core.home.sharedSoon"
  ],
  [
   "text",
   "<span>",
   "Terug naar mijn leven",
   "home.backLife",
   "core.home.sharedBack"
  ],
  [
   "text",
   "<h1 class=\"sheet-title\" data-i18n=\"home.notifications\">",
   "Meldingen",
   "home.notifications",
   "core.home.notificationsHeading"
  ],
  [
   "text",
   "<p class=\"sheet-sub\">",
   "Belangrijke momenten, zonder dat je steeds hoeft te zoeken.",
   "home.notificationsSubtitle",
   "core.home.notificationsSubtitle"
  ],
  [
   "text",
   "<strong>",
   "Hier verschijnen straks je meldingen.",
   "home.notificationSoon",
   "core.home.notificationSoon"
  ],
  [
   "text",
   "<span>",
   "Terug naar mijn leven",
   "home.backLife",
   "core.home.notificationsBack"
  ],
  [
   "aria-label",
   "<nav class=\"flow-nav\" aria-label=\"TALERA hoofdnavigatie\">",
   "",
   "home.mainNav",
   "core.home.mainNavAria"
  ],
  [
   "aria-label",
   "<a id=\"navMore\" href=\"/present?talera_menu=hub\" aria-label=\"Meer\">",
   "",
   "present.more",
   "core.home.navMoreAria"
  ]
 ],
 "/present": [
  ["text","<div class=\"focus\" id=\"focusText\">","vandaag","present.today","core.present.focusToday"],
  [
   "aria-label",
   "<section class=\"timeline\" id=\"surface\" aria-label=\"TALERA levenslijn\">",
   "",
   "present.timeline",
   "core.present.timelineAria"
  ],
  [
   "text",
   "<div class=\"zoom-hint\" id=\"zoomHint\">",
   "Knijp om in te zoomen",
   "core.present.zoomHint",
   "core.present.zoomHint"
  ],
  [
   "aria-label",
   "<section class=\"memory-space\" aria-label=\"Ruimte voor actieve herinnering\">",
   "",
   "present.activeSpace",
   "core.present.activeSpaceAria"
  ],
  [
   "alt",
   "<img class=\"example-photo\" id=\"memoryPhotoA\" alt=\"Foto bij actieve herinnering\">",
   "",
   "core.present.photoAlt",
   "core.present.photoAlt"
  ],
  [
   "aria-label",
   "<nav aria-label=\"TALERA navigatie\">",
   "",
   "core.present.navAria",
   "core.present.navAria"
  ],
  [
   "text",
   "<span>",
   "Vertellen",
   "present.tell",
   "core.present.tellButton"
  ],
  [
   "aria-label",
   "<button class=\"home active\" type=\"button\" aria-label=\"Home\" aria-current=\"page\">",
   "",
   "core.present.homeAria",
   "core.present.homeAria"
  ],
  [
   "text",
   "<span>",
   "Meer",
   "present.more",
   "core.present.moreButton"
  ],
  [
   "aria-label",
   "<nav class=\"bottom-nav\" id=\"taleraPageNav\" aria-label=\"Hoofdnavigatie TALERA\">",
   "",
   "core.present.mainNavAria",
   "core.present.mainNavAria"
  ],
  [
   "text",
   "<span>",
   "Vertel",
   "core.present.tellTab",
   "core.present.tellTab"
  ],
  [
   "text",
   "<span>",
   "Tijdlijn",
   "present.timelineTab",
   "core.present.timelineTab"
  ],
  [
   "text",
   "<span>",
   "Presentatie",
   "present.title",
   "core.present.presentationTab"
  ]
 ],
 "/tell": [
  [
   "text",
   "<button id=\"back\" type=\"button\">",
   "← Terug",
   "core.tell.backButton",
   "core.tell.backButton"
  ]
 ]
};
const dynamicPositions={
 "/mijn-leven": [
  [
   "title.textContent='Jaren '+decade;",
   "window.TaleraI18n.setText(title,'core.home.decadeTitle',{year:decade});"
  ],
  [
   "summary.textContent=own?own+' eigen':example?example+' voorbeelden':'nog leeg';",
   "window.TaleraI18n.setText(summary,own?(own===1?'core.home.yearOwnOne':'core.home.yearOwnMany'):example?(example===1?'core.home.yearExampleOne':'core.home.yearExampleMany'):'core.home.yearEmpty',{count:own||example});"
  ],
  [
   "detail.textContent=ownCount?ownCount+' eigen herinneringen':memories.length+' voorbeelden';",
   "window.TaleraI18n.setText(detail,ownCount?(ownCount===1?'core.home.decadeOwnOne':'core.home.decadeOwnMany'):(memories.length===1?'core.home.decadeExampleOne':'core.home.decadeExampleMany'),{count:ownCount||memories.length});"
  ],
  [
   "$('myCount').textContent=own.length+' bewaard';",
   "window.TaleraI18n.setText($('myCount'),own.length===1?'core.home.savedOne':'core.home.savedMany',{count:own.length});"
  ],
  [
   "kind.textContent=m.demo?'Voorbeeldherinnering · '+m.year:'Mijn herinnering · '+m.year;",
   "window.TaleraI18n.setText(kind,m.demo?'core.home.heroYearExample':'core.home.heroYearOwn',{year:m.year});"
  ],
  [
   "<small id=\"myCount\">0 bewaard</small>",
   "<small id=\"myCount\" data-i18n=\"core.home.savedInitial\">0 bewaard</small>"
  ],
  [
   "<span id=\"v17-year-summary\">Kies een jaar",
   "<span id=\"v17-year-summary\" data-i18n=\"core.home.yearSummaryInitial\">Kies een jaar"
  ],
  [
   "<p class=\"v17-empty-year\">Kies een jaar om je herinneringen terug te vinden.",
   "<p class=\"v17-empty-year\" data-i18n=\"core.home.yearEmptyInitial\">Kies een jaar om je herinneringen terug te vinden."
  ],
  [
   "<div class=\"empty\"><strong data-i18n=\"core.home.sharedSoon\">Hier komt straks jullie gedeelde verhaal.</strong>Contacten, uitnodigingen en ontvangen herinneringen worden nog ontwikkeld. Deze eerste versie laat zien hoe je ze straks vanzelf terugvindt.",
   "<div class=\"empty\" data-i18n=\"core.home.sharedEmptyDescription\"><strong data-i18n=\"core.home.sharedSoon\">Hier komt straks jullie gedeelde verhaal.</strong>Contacten, uitnodigingen en ontvangen herinneringen worden nog ontwikkeld. Deze eerste versie laat zien hoe je ze straks vanzelf terugvindt."
  ],
  [
   "<div class=\"empty\"><strong data-i18n=\"core.home.notificationSoon\">Hier verschijnen straks je meldingen.</strong>Bijvoorbeeld wanneer iemand een herinnering met je deelt. Er worden in deze proefversie nog geen meldingen verzonden of opgeslagen.",
   "<div class=\"empty\" data-i18n=\"core.home.notificationsEmptyDescription\"><strong data-i18n=\"core.home.notificationSoon\">Hier verschijnen straks je meldingen.</strong>Bijvoorbeeld wanneer iemand een herinnering met je deelt. Er worden in deze proefversie nog geen meldingen verzonden of opgeslagen."
  ],
  [
   "<a id=\"navMore\" href=\"/present?talera_menu=hub\" aria-label=\"Meer\" data-i18n-aria-label=\"core.home.navMoreAria\">",
   "<a id=\"navMore\" href=\"/present?talera_menu=hub\" aria-label=\"Meer\" data-i18n-aria-label=\"core.home.navMoreAria\" data-i18n=\"core.home.moreNavText\">"
  ],
  [
   "p.textContent='Nog geen herinneringen uit '+current+'. Je kunt wel naar dit jaar reizen op de tijdlijn.'",
   "window.TaleraI18n.setText(p,'core.home.emptyYearMessage',{year:current})",
   1
  ],
  [
   "p.textContent='En nog '+(matches.length-2)+' herinneringen uit dit jaar.'",
   "window.TaleraI18n.setText(p,matches.length-2===1?'core.home.moreYearOne':'core.home.moreYearMany',{count:matches.length-2})",
   1
  ],
  [
   "$('myCards').textContent='Je eigen herinneringen konden niet worden geopend.'",
   "window.TaleraI18n.setText($('myCards'),'core.home.loadError')",
   1
  ],
  [
   "p.textContent='Nog geen levensjaren om te bekijken.'",
   "window.TaleraI18n.setText(p,'core.home.noLifeYears')",
   1
  ],
  [
   "msg.textContent='Verwijderen mislukt: '+err.message",
   "window.TaleraI18n.setText(msg,'core.home.deleteFailure',{detail:err.message})",
   1
  ],
  [
   "action.textContent='Bezig…'",
   "window.TaleraI18n.setText(action,'core.home.deleting')",
   1
  ],
  [
   "action.textContent='Verwijderen'",
   "window.TaleraI18n.setText(action,'core.home.delete')",
   1
  ],
  [
   "badge.textContent='VOORBEELD'",
   "window.TaleraI18n.setText(badge,'core.home.exampleCardBadge')",
   1
  ]
 ],
 "/present": [
  [
   "audioLabel.textContent='Pauze';",
   "window.TaleraI18n.setText(audioLabel,'core.present.audioPaused');"
  ],
  [
   "loadingBadge.textContent='Foto wordt geladen…'",
   "window.TaleraI18n.setText(loadingBadge,'core.present.photoLoading')",
   1
  ],
  [
   "savedBadge.textContent='Je verhaal is veilig opgeslagen'",
   "window.TaleraI18n.setText(savedBadge,'core.present.safeSaved')",
   1
  ],
  [
   "retry.textContent='Opnieuw proberen'",
   "window.TaleraI18n.setText(retry,'core.present.retry')",
   1
  ],
  [
   "audioLabel.textContent='Opnieuw'",
   "window.TaleraI18n.setText(audioLabel,'core.present.playRetry')",
   1
  ],
  [
   "button.textContent='▶ Beluister'",
   "window.TaleraI18n.setText(button,'core.present.legacyListenButton')",
   1
  ],
  [
   "hint.textContent='▶ Beluister'",
   "window.TaleraI18n.setText(hint,'core.present.legacyListenHint')",
   1
  ],
  [
   "<span>Foto’s beheren</span><span>›</span></button>",
   "<span data-i18n=\"core.present.managePhotosAction\">Foto’s beheren</span><span>›</span></button>"
  ],
  [
   "focusText.textContent=window.TaleraI18n?.t(\"present.today\")||\"vandaag\";",
   "window.TaleraI18n.setText(focusText,'core.present.focusToday');",
   1
  ],
  [
   "audioLabel.textContent='Laden';audioButton.setAttribute('aria-label','Gesproken verhaal laden');",
   "window.TaleraI18n.setText(audioLabel,'core.present.audioLoadingLabel');window.TaleraI18n.setTextAttribute(audioButton,'aria-label','core.present.audioLoadingAria');",
   1
  ],
  [
   "audioButton.setAttribute('aria-label','Gesproken verhaal pauzeren')",
   "window.TaleraI18n.setTextAttribute(audioButton,'aria-label','core.present.audioPausedAria')",
   1
  ],
  [
   "audioButton.setAttribute('aria-label','Gesproken verhaal opnieuw laden')",
   "window.TaleraI18n.setTextAttribute(audioButton,'aria-label','core.present.audioRetryAria')",
   1
  ],
  [
   "audioLabel.textContent='Tik om te luisteren';audioButton.setAttribute('aria-label','Tik om het gesproken verhaal te starten');",
   "window.TaleraI18n.setText(audioLabel,'core.present.audioTapLabel');window.TaleraI18n.setTextAttribute(audioButton,'aria-label','core.present.audioTapAria');",
   1
  ],
  [
   "audioLabel.textContent=(audio.currentTime>0&&!audio.ended)?'Verder':'Luister';",
   "window.TaleraI18n.setText(audioLabel,(audio.currentTime>0&&!audio.ended)?'core.present.audioResumeLabel':'core.present.audioListenLabel');",
   1
  ],
  [
   "audioButton.setAttribute('aria-label',(audio.currentTime>0&&!audio.ended)?'Verder luisteren naar het gesproken verhaal':'Luister naar het gesproken verhaal');",
   "window.TaleraI18n.setTextAttribute(audioButton,'aria-label',(audio.currentTime>0&&!audio.ended)?'core.present.audioResumeAria':'core.present.audioListenAria');",
   1
  ]
 ],
 "/tell": [
  [
   "playback.textContent=preview.paused?'▶ Terugluisteren':'Ⅱ Pauze'",
   "window.TaleraI18n.setText(playback,preview.paused?'core.tell.previewReplay':'core.tell.previewPause')"
  ],
  [
   "pause.textContent='Pauze';",
   "window.TaleraI18n.setText(pause,'core.tell.recordPause');"
  ],
  [
   "if(write)write.textContent='Schrijven';",
   "if(write)window.TaleraI18n.setText(write,'core.tell.writeButton1');"
  ],
  [
   "  write.textContent='Schrijven';",
   "  window.TaleraI18n.setText(write,'core.tell.writeButton2');"
  ],
  [
   "write.setAttribute('aria-label','Schrijven');",
   "window.TaleraI18n.setTextAttribute(write,'aria-label','core.tell.writeAria');"
  ],
  [
   "write.textContent='✎ Schrijven';",
   "window.TaleraI18n.setText(write,'core.tell.writeButtonIcon');"
  ],
  [
   "if(b)b.setAttribute('aria-label','Terug')",
   "if(b)window.TaleraI18n.setTextAttribute(b,'aria-label','core.tell.backAriaDynamic')"
  ],
  [
   "new Date(draft.date+'T12:00:00').toLocaleDateString('nl-NL',",
   "new Date(draft.date+'T12:00:00').toLocaleDateString(window.TaleraI18n.locale,"
  ],
  [
   "$('busyProgress').textContent='Origineel '+(i+1)+' van '+keys.length",
   "window.TaleraI18n.setText($('busyProgress'),'core.tell.originalProgress',{index:i+1,total:keys.length})",
   1
  ],
  [
   "$('busyProgress').textContent='Bestaande herinneringen vergelijken · '+checked",
   "window.TaleraI18n.setText($('busyProgress'),'core.tell.compareProgress',{count:checked})",
   1
  ],
  [
   "confirm.textContent='Bezig…'",
   "window.TaleraI18n.setText(confirm,'core.tell.deleteBusy')",
   1
  ],
  [
   "confirm.textContent='Verwijderen'",
   "window.TaleraI18n.setText(confirm,'core.tell.deleteConfirm')",
   1
  ],
  [
   "speak.textContent='Vertellen'",
   "window.TaleraI18n.setText(speak,'core.tell.speakLabel1')",
   2
  ],
  [
   "speak.textContent='Vertellen'",
   "window.TaleraI18n.setText(speak,'core.tell.speakLabel2')",
   1
  ],
  [
   "speak.textContent='🎙 Vertellen'",
   "window.TaleraI18n.setText(speak,'core.tell.speakIcon')",
   1
  ],
  [
   "publish.textContent='Plaatsen op tijdlijn'",
   "window.TaleraI18n.setText(publish,'core.tell.publishTimeline')",
   1
  ],
  [
   "done.textContent='Klaar'",
   "window.TaleraI18n.setText(done,'core.tell.writerDone')",
   1
  ],
  [
   "error.textContent='Kies een geldige dag, maand, seizoen of jaar.'",
   "window.TaleraI18n.setText(error,'core.tell.dateValidation')",
   1
  ],
  [
   "$('publish').textContent='Op mijn tijdlijn plaatsen'",
   "window.TaleraI18n.setText($('publish'),'core.tell.publishButton')",
   1
  ],
  [
   "status.textContent='Stop eerst je opname en wacht tot deze is bewaard.'",
   "window.TaleraI18n.setText(status,'core.tell.recordWait')",
   1
  ],
  [
   "start.textContent='Opname bewaren…'",
   "window.TaleraI18n.setText(start,'core.tell.recordSaving')",
   1
  ],
  [
   "start.textContent='■ Stoppen'",
   "window.TaleraI18n.setText(start,'core.tell.recordStop1')",
   2
  ],
  [
   "start.textContent='■ Stoppen'",
   "window.TaleraI18n.setText(start,'core.tell.recordStop2')",
   1
  ],
  [
   "status.textContent='Deze browser ondersteunt opnemen niet.'",
   "window.TaleraI18n.setText(status,'core.tell.recordUnsupported')",
   1
  ],
  [
   "start.textContent='Microfoon openen…'",
   "window.TaleraI18n.setText(start,'core.tell.micOpening')",
   1
  ],
  [
   "start.textContent='● Opnemen'",
   "window.TaleraI18n.setText(start,'core.tell.recordStart1')",
   4
  ],
  [
   "start.textContent='● Opnemen'",
   "window.TaleraI18n.setText(start,'core.tell.recordStart2')",
   3
  ],
  [
   "start.textContent='● Opnemen'",
   "window.TaleraI18n.setText(start,'core.tell.recordStart3')",
   2
  ],
  [
   "start.textContent='● Opnemen'",
   "window.TaleraI18n.setText(start,'core.tell.recordStart4')",
   1
  ],
  [
   "start.textContent='Opslaan…'",
   "window.TaleraI18n.setText(start,'core.tell.recordSave')",
   1
  ],
  [
   "status.textContent='Bewaren niet gelukt: '+e.message+'. De vorige opname is behouden.'",
   "window.TaleraI18n.setText(status,'core.tell.recordRestoreFailure',{detail:e.message})",
   1
  ],
  [
   "pause.textContent='Hervatten'",
   "window.TaleraI18n.setText(pause,'core.tell.resume')",
   1
  ],
  [
   "status.textContent='Opname gepauzeerd.'",
   "window.TaleraI18n.setText(status,'core.tell.pausedStatus')",
   1
  ],
  [
   "status.textContent='Opname hervat.'",
   "window.TaleraI18n.setText(status,'core.tell.resumedStatus')",
   1
  ],
  [
   "approve.textContent='Je herinnering bewaren…'",
   "window.TaleraI18n.setText(approve,'core.tell.savingMemory')",
   1
  ],
  [
   "approve.textContent='Op mijn tijdlijn plaatsen'",
   "window.TaleraI18n.setText(approve,'core.tell.publishApprove1')",
   2
  ],
  [
   "approve.textContent='Op mijn tijdlijn plaatsen'",
   "window.TaleraI18n.setText(approve,'core.tell.publishApprove2')",
   1
  ],
  [
   "$('v13Error').textContent='Kies een geldige datum.'",
   "window.TaleraI18n.setText($('v13Error'),'core.tell.dateInvalid')",
   1
  ],
  [
   "$('v13Error').textContent='Datumveld niet beschikbaar.'",
   "window.TaleraI18n.setText($('v13Error'),'core.tell.dateUnavailable')",
   1
  ],
  [
   "$('v13Error').textContent='Probeer opnieuw.'",
   "window.TaleraI18n.setText($('v13Error'),'core.tell.dateTryAgain')",
   1
  ],
  [
   "$('back').textContent=view==='work'?'← Herinneringen':view==='overview'?'← Terug':'← Terug'",
   "window.TaleraI18n.setText($('back'),view==='work'?'core.tell.workBack':view==='overview'?'core.tell.overviewBack':'core.tell.startBack')"
  ],
  [
   "<textarea id=\"story\" placeholder=\"Wat wil je over dit moment vertellen?\">",
   "<textarea id=\"story\" data-i18n-placeholder=\"core.tell.storyPlaceholder\" placeholder=\"Wat wil je over dit moment vertellen?\">"
  ],
  [
   "choices.setAttribute('aria-label',text('tag.selected','Mijn favoriete kenmerken'))",
   "window.TaleraI18n.setTextAttribute(choices,'aria-label','core.tell.favoriteChoicesAria')"
  ],
  [
   "id=\"taleraV61RecPause\" hidden>Pauze</button>",
   "id=\"taleraV61RecPause\" data-i18n=\"core.tell.recorderPauseInitial\" hidden>Pauze</button>"
  ],
  [
   "state.recipientListening?'Pauze':'Luisteren'",
   "window.TaleraI18n.t(state.recipientListening?'core.tell.shareRecipientPause':'core.tell.shareRecipientListen')"
  ],
  [
   "buttonAction('prototype-setting','NL','Taal','Nederlands')",
   "buttonAction('prototype-setting','NL',window.TaleraI18n.t('core.tell.legacySettingsLanguage'),'Nederlands')"
  ],
  [
   "class=\"talera-share-back\" type=\"button\" data-action=\"back\" aria-label=\"Terug\"",
   "class=\"talera-share-back\" type=\"button\" data-action=\"back\" data-i18n-aria-label=\"core.tell.shareBackAria\" aria-label=\"Terug\""
  ],
  [
   "class=\"talera-share-secondary\" type=\"button\" data-action=\"back\">Terug</button>",
   "class=\"talera-share-secondary\" type=\"button\" data-action=\"back\" data-i18n=\"core.tell.sharePreviewBack\">Terug</button>"
  ]
 ]
};
const sourceHash=s=>createHash('sha256').update(s).digest('hex');
export function centralizeCoreLanguage(html,route){
 const pattern=/<script id="talera-v23-i18n">([\s\S]*?)<\/script>/g;
 const matches=[...html.matchAll(pattern)];
 assert.equal(matches.length,1,'TALERA_LANGUAGE_ENGINE_MARKER_DRIFT '+route);
 const engine=matches[0][1];
 assert.equal(sourceHash(engine),originalSha,'TALERA_LANGUAGE_ENGINE_SOURCE_DRIFT');
 const lines=engine.split('\n');
 assert.ok(lines[2].startsWith('const PACKS=')&&lines[3].startsWith('const TALERA_AUDIT_EXTRA_PACKS='),'TALERA_LANGUAGE_PACK_SOURCE_DRIFT');
 const packs=Object.fromEntries(Object.entries(languageCatalog).map(([lang,pack])=>[lang,Object.fromEntries(Object.entries(pack).filter(([key])=>originalKeys.includes(key)||key.startsWith('core.')||key.startsWith('pwa.')||key.startsWith('menu.')||key.startsWith('guest.native.')||key.startsWith('guest.api.')))]));
 lines.splice(2,3,'const PACKS='+JSON.stringify(packs).replace(/</g,'\\u003c')+';');
 let next=lines.join('\n');
 const replace=(old,value)=>{assert.equal(next.split(old).length,2,'TALERA_LANGUAGE_RUNTIME_SOURCE_DRIFT: '+old);next=next.replace(old,value)};
 replace("const LANGS=['nl','en','de','fr','es'];","const LANGS=Object.keys(PACKS);");
 replace("const browser=(navigator.languages?.[0]||navigator.language||'nl').slice(0,2).toLowerCase();return LANGS.includes(browser)?browser:'nl'","const browser=(navigator.languages?.length?navigator.languages:[navigator.language]).map(x=>String(x).slice(0,2).toLowerCase());return browser.find(l=>LANGS.includes(l))||'en'");
 replace("for(const [key,val] of Object.entries(PACKS.nl)){if(!sourceToKey.has(val))sourceToKey.set(val,key)}","for(const [val,key] of "+JSON.stringify(legacySourceEntries()).replace(/</g,'\\u003c')+"){sourceToKey.set(val,key)}");
 replace("const localized=(key)=>PACKS[lang]?.[key]||PACKS.nl[key]||key;","const localized=(key,params={})=>(typeof PACKS.nl[key]!=='string'?key:!PACKS.nl[key].trim()?'':(PACKS[lang]?.[key]??PACKS.en[key]??PACKS.nl[key])).replace(/\\{([a-zA-Z][a-zA-Z0-9_]*)\\}/g,(whole,name)=>Object.prototype.hasOwnProperty.call(params,name)?String(params[name]):whole);");
 replace("if(!node?.parentElement||isUserContent(node))return;","if(!node?.parentElement||node.parentElement.closest('[data-talera-explicit-language]')||isUserContent(node))return;");
 replace("function renderAttrs(el){","function renderAttrs(el){if(el.closest('[data-talera-explicit-language]'))return;");
 replace("const ATTRIBUTE_NAMES=['aria-label','placeholder','title'];","const ATTRIBUTE_NAMES=['aria-label','placeholder','title','alt'];");
 replace("[aria-label],[title],[placeholder]","[aria-label],[title],[placeholder],[alt]");
 replace("document.documentElement.setAttribute('lang',lang);","document.documentElement.setAttribute('lang',lang); const manifest=document.querySelector('link[rel=manifest]'); if(manifest){const url=new URL(manifest.href,location.href); if(url.origin===location.origin&&url.pathname==='/manifest.webmanifest'&&url.searchParams.get('lang')!==lang){url.searchParams.set('lang',lang);manifest.href=url.pathname+url.search}}");

 replace("function dynamic(source){\n let match;\n if((match=/^Jaren\\s+(\\d{4})$/i.exec(source)))return localized('home.era')+' '+match[1];\n if((match=/^(\\d+)\\s+eigen herinneringen$/i.exec(source)))return match[1]+' '+localized('home.ownedCount');\n if((match=/^(\\d+)\\s+voorbeelden$/i.exec(source)))return match[1]+' '+localized('home.examples').toLocaleLowerCase(LOCALES[lang]);\n if((match=/^(\\d+)\\s+eigen$/i.exec(source)))return match[1]+' '+localized('home.ownShort');\n if((match=/^(\\d+)\\s+bewaard$/i.exec(source)))return match[1]+' '+localized('home.saved');\n if((match=/^(Mijn herinnering|Voorbeeldherinnering)\\s+·\\s+(\\d{4})$/i.exec(source)))return localized(match[1]==='Mijn herinnering'?'home.myMemory':'home.example')+' · '+match[2];\n if((match=/^(\\d+)\\s+(voorbeelden|eigen)\\s*$/i.exec(source)))return match[1]+' '+localized(match[2]==='eigen'?'home.ownShort':'home.examples').toLocaleLowerCase(LOCALES[lang]);\n if((match=/^(←|↗|✎|●|■|🎙)\\s+(.+)$/u.exec(source))){\n  const key=sourceToKey.get(match[2]);\n  if(key)return match[1]+' '+localized(key);\n }\n const date=translateDate(source);if(date!==null)return date;\n return null;\n}\n","function dynamic(source){\n // Transitional fallback for older non-migrated positions: always translate complete phrases.\n let match;\n if((match=/^Jaren\\s+(\\d{4})$/i.exec(source)))return localized('core.home.decadeTitle',{year:match[1]});\n if((match=/^(\\d+)\\s+eigen herinnering(?:en)?$/i.exec(source)))return localized(Number(match[1])===1?'core.home.decadeOwnOne':'core.home.decadeOwnMany',{count:match[1]});\n if((match=/^(\\d+)\\s+voorbeeld(?:en)?$/i.exec(source)))return localized(Number(match[1])===1?'core.home.decadeExampleOne':'core.home.decadeExampleMany',{count:match[1]});\n if((match=/^(\\d+)\\s+eigen$/i.exec(source)))return localized(Number(match[1])===1?'core.home.yearOwnOne':'core.home.yearOwnMany',{count:match[1]});\n if((match=/^(\\d+)\\s+bewaard$/i.exec(source)))return localized(Number(match[1])===1?'core.home.savedOne':'core.home.savedMany',{count:match[1]});\n if((match=/^(Mijn herinnering|Voorbeeldherinnering)\\s+·\\s+(\\d{4})$/i.exec(source)))return localized(match[1]==='Mijn herinnering'?'core.home.heroYearOwn':'core.home.heroYearExample',{year:match[2]});\n if((match=/^(←|↗|✎|●|■|🎙)\\s+(.+)$/u.exec(source))){\n  const key=sourceToKey.get(match[2]);\n  if(key)return match[1]+' '+localized(key);\n }\n const date=translateDate(source);if(date!==null)return date;\n return null;\n}\n");
 replace("const textInfo=new WeakMap(),attrInfo=new WeakMap();","const textInfo=new WeakMap(),attrInfo=new WeakMap(),boundText=new WeakMap();\nfunction setText(el,key,params={}){\n if(!el)return;\n const value=localized(key,params);\n el.removeAttribute('data-i18n');\n el.setAttribute('data-talera-bound-text','');\n boundText.set(el,{key,params,rendered:value});\n if(el.textContent!==value)el.textContent=value;\n}\nfunction setTextAttribute(el,attr,key){\n if(!el)return;\n el.setAttribute('data-i18n-'+attr,key);\n el.setAttribute(attr,localized(key));\n}\nfunction refreshBoundText(){\n for(const el of document.querySelectorAll('[data-talera-bound-text]')){\n  const old=boundText.get(el);\n  if(!old||el.textContent!==old.rendered){boundText.delete(el);el.removeAttribute('data-talera-bound-text');continue}\n  const value=localized(old.key,old.params);old.rendered=value;\n  if(el.textContent!==value)el.textContent=value;\n }\n}");
 replace("if(!node?.parentElement||node.parentElement.closest('[data-talera-explicit-language]')||isUserContent(node))return;","if(!node?.parentElement||node.parentElement.closest('[data-talera-explicit-language],[data-talera-bound-text]')||isUserContent(node))return;");
 replace(" if(!document.body)return;\n const walker="," if(!document.body)return;\n refreshBoundText();\n const walker=");
 replace("t:localized,formatDate,setLanguage,refresh:schedule","t:localized,setText,setTextAttribute,formatDate,setLanguage,refresh:schedule");
 replace("document.title='TALERA · '+(page.startsWith('/tell')?localized('tell.title'):page.startsWith('/present')?localized('present.title'):page.startsWith('/meldingen')?localized('home.notifications'):page.startsWith('/gedeeld')?localized('home.sharedTitle'):localized('home.myLife'));","document.title=localized(page.startsWith('/tell')?'core.document.tell':page.startsWith('/present')?'core.document.present':page.startsWith('/meldingen')?'core.document.notifications':page.startsWith('/gedeeld')?'core.document.shared':'core.document.home');");
 replace("select.setAttribute('aria-label',localized('common.language'))}","select.setAttribute('aria-label',localized('core.picker.aria'));const label=document.querySelector('.talera-v23-language-label');if(label&&label.textContent!==localized('core.picker.label'))label.textContent=localized('core.picker.label')}");
 replace("label.textContent=localized('common.language');","label.textContent=localized('core.picker.label'); label.setAttribute('data-i18n','core.picker.label');");
 replace("select.setAttribute('aria-label',localized('common.language'));","select.setAttribute('data-i18n-aria-label','core.picker.aria');select.setAttribute('aria-label',localized('core.picker.aria'));");

 // Fixed position tags are inserted only into markup, never inline JS, user data, or media state.
 next=explicitOnlyRuntime(next);
 // Parameters are an explicit per-element binding. No recognition of personal
 // title text, no lookup by displayed wording, no additional storage or request.
 replace("const translation=key?localized(key):null;","const translation=key?localized(key,ariaBindingParams(el,key)):null;");
 replace("function renderAttrs(el){","function ariaBindingParams(el,key){\n if(el.getAttribute('data-i18n-aria-label')!==key)return {};\n try{const binding=JSON.parse(el.getAttribute('data-talera-aria-params')||'null');return binding?.key===key&&binding.params&&typeof binding.params==='object'?binding.params:{}}catch{return {}}\n}\nfunction renderAttrs(el){");
 let output=html.replace(pattern,()=>'<script id="talera-v23-i18n">'+next+'</script>');
 const chunks=output.split(/(<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>)/gi);
 for(const [kind,tag,text,sourceKey,key] of positions[route]||[]){
  const search=tag+(kind==='text'?text:'');
  let index=chunks.findIndex((chunk,i)=>i%2===0&&chunk.includes(search));
  if(index<0)throw Error('TALERA_LANGUAGE_POSITION_DRIFT: '+route+' '+key);
  const c=chunks[index],at=c.indexOf(search);
  const attr=kind==='text'?'data-i18n':'data-i18n-'+kind;
  const existing=new RegExp('\\s'+attr+'="[^"]*"');
  const updated=existing.test(tag)?tag.replace(existing,' '+attr+'="'+key+'"'):tag.replace(/>$/,' '+attr+'="'+key+'">');
  chunks[index]=c.slice(0,at)+updated+(kind==='text'?text:'')+c.slice(at+search.length);
 }
 return {html:applyContextualCore(chunks.join(''),route),engine:next,asset:sourceHash(next)+'.js'};
}
export function applyContextualCore(html,route){
 let localizedHtml=html;
 for(const [before,after,expected=1] of dynamicPositions[route]||[]){
  const count=localizedHtml.split(before).length-1;
  assert.equal(count,expected,'TALERA_DYNAMIC_LANGUAGE_POSITION_DRIFT '+route+' '+before);
  localizedHtml=localizedHtml.replace(before,()=>after);
 }
 return localizedHtml;
}

// Independently localized positions in the final generated route, after all layout transformations.
const lateTextPositions={
 "/mijn-leven": [
  ["script:talera-flow-v16","a.setAttribute('aria-label','Bekijk '+o.title)","(a.setAttribute('data-talera-aria-params',JSON.stringify({key:'core.home.flowCardTitleAria',params:{title:String(o.title)}})),a.setAttribute('data-i18n-aria-label','core.home.flowCardTitleAria'),a.setAttribute('aria-label',window.TaleraI18n?.t?window.TaleraI18n.t('core.home.flowCardTitleAria',{title:String(o.title)}):__TALERA_NL_FALLBACK__.replaceAll('{title}',()=>String(o.title))))","core.home.flowCardTitleAria","Bekijk {title}"],
  ["script:talera-v18-phases-js","button.setAttribute('aria-label','Bekijk herinneringen uit de jaren '+decade)","(button.setAttribute('data-talera-aria-params',JSON.stringify({key:'core.home.decadeButtonAria',params:{year:String(decade)}})),button.setAttribute('data-i18n-aria-label','core.home.decadeButtonAria'),button.setAttribute('aria-label',window.TaleraI18n?.t?window.TaleraI18n.t('core.home.decadeButtonAria',{year:String(decade)}):__TALERA_NL_FALLBACK__.replaceAll('{year}',()=>String(decade))))","core.home.decadeButtonAria","Bekijk herinneringen uit de jaren {year}"],
  ["script:talera-v5-pencil-script","pencil.setAttribute('aria-label','Actieve herinnering bewerken')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(pencil,'aria-label','core.home.activeEditAria'):(pencil.setAttribute('data-i18n-aria-label','core.home.activeEditAria'),pencil.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.home.activeEditAria","Actieve herinnering bewerken"],
  ["script:talera-v22-home-js","el.setAttribute('aria-label','Bekijk deze herinnering')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(el,'aria-label','core.home.cardViewAria'):(el.setAttribute('data-i18n-aria-label','core.home.cardViewAria'),el.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.home.cardViewAria","Bekijk deze herinnering","home.viewMemory"],
  ["script:talera-v7-published-js","del.setAttribute('aria-label','Herinnering verwijderen')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(del,'aria-label','core.home.deleteMemoryAria'):(del.setAttribute('data-i18n-aria-label','core.home.deleteMemoryAria'),del.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.home.deleteMemoryAria","Herinnering verwijderen","present.deleteMemory"],
  ["script:talera-v7-published-js","del.title='Herinnering verwijderen'","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(del,'title','core.home.deleteMemoryTitle'):(del.setAttribute('data-i18n-title','core.home.deleteMemoryTitle'),del.setAttribute('title',__TALERA_NL_FALLBACK__)))","core.home.deleteMemoryTitle","Herinnering verwijderen","present.deleteMemory"],
  ["script:talera-v7-published-js","overlay.setAttribute('aria-label','Herinnering verwijderen')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(overlay,'aria-label','core.home.deleteDialogAria'):(overlay.setAttribute('data-i18n-aria-label','core.home.deleteDialogAria'),overlay.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.home.deleteDialogAria","Herinnering verwijderen","present.deleteMemory"],
  ["script:talera-v5-pencil-script","pencil.title='Herinnering bewerken'","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(pencil,'title','core.home.activeEditTitle'):(pencil.setAttribute('data-i18n-title','core.home.activeEditTitle'),pencil.setAttribute('title',__TALERA_NL_FALLBACK__)))","core.home.activeEditTitle","Herinnering bewerken","tell.editMemory"],
  [
   "html",
   "bold.textContent='Jouw verhaal begint hier.'",
   "window.TaleraI18n.setText(bold,'core.home.emptyMemoriesHeading')",
   "core.home.emptyMemoriesHeading",
   "Jouw verhaal begint hier.",
   "tell.storyStarts"
  ],
  [
   "html",
   "n.append(bold,document.createTextNode('Voeg je eerste herinnering toe.'));",
   "const emptyInstruction=document.createElement('span');window.TaleraI18n.setText(emptyInstruction,'core.home.emptyMemoriesInstruction');n.append(bold,emptyInstruction);",
   "core.home.emptyMemoriesInstruction",
   "Voeg je eerste herinnering toe."
  ],
  [
   "version",
   "btn.textContent='Nu vernieuwen'",
   "window.TaleraI18n.setText(btn,'core.home.versionReloadButton')",
   "core.home.versionReloadButton",
   "Nu vernieuwen"
  ],
  [
   "version",
   "btn.textContent='Controleer appversie'",
   "window.TaleraI18n.setText(btn,'core.home.versionCheckButton')",
   "core.home.versionCheckButton",
   "Controleer appversie"
  ],
  [
   "version",
   "close.setAttribute('aria-label','Sluiten')",
   "window.TaleraI18n.setTextAttribute(close,'aria-label','core.home.versionCloseAria')",
   "core.home.versionCloseAria",
   "Sluiten",
   "common.close"
  ]
 ],
 "/present": [
  ["script:talera-memory-presentation-controls-controller","consent.setAttribute('aria-label','Automatisch luisteren inschakelen')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(consent,'aria-label','core.present.autoListenConsentAria'):(consent.setAttribute('data-i18n-aria-label','core.present.autoListenConsentAria'),consent.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.autoListenConsentAria","Automatisch luisteren inschakelen","present.autoListen"],
  ["script:talera-v5-pencil-script","pencil.setAttribute('aria-label','Actieve herinnering bewerken')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(pencil,'aria-label','core.present.activeEditAria'):(pencil.setAttribute('data-i18n-aria-label','core.present.activeEditAria'),pencil.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.activeEditAria","Actieve herinnering bewerken"],
  ["script:talera-v15-appbar-script","bar.setAttribute('aria-label','TALERA presentatie')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(bar,'aria-label','core.present.appBarAria'):(bar.setAttribute('data-i18n-aria-label','core.present.appBarAria'),bar.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.appBarAria","TALERA presentatie"],
  ["script:talera-v22-present-js","a.setAttribute('aria-label','Terug naar Mijn leven')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(a,'aria-label','core.present.flowHomeAria'):(a.setAttribute('data-i18n-aria-label','core.present.flowHomeAria'),a.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.flowHomeAria","Terug naar Mijn leven","present.backLife"],
  ["script:talera-v22-present-js","back.setAttribute('aria-label','Terug naar Mijn leven')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(back,'aria-label','core.present.flowBackAria'):(back.setAttribute('data-i18n-aria-label','core.present.flowBackAria'),back.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.flowBackAria","Terug naar Mijn leven","present.backLife"],
  ["script:talera-v22-present-js","pencil.title='Herinnering bewerken'","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(pencil,'title','core.present.articleEditTitle'):(pencil.setAttribute('data-i18n-title','core.present.articleEditTitle'),pencil.setAttribute('title',__TALERA_NL_FALLBACK__)))","core.present.articleEditTitle","Herinnering bewerken","tell.editMemory"],
  ["script:talera-v22-present-js","pencil.setAttribute('aria-label','Bewerk deze herinnering')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(pencil,'aria-label','core.present.articleEditAria'):(pencil.setAttribute('data-i18n-aria-label','core.present.articleEditAria'),pencil.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.articleEditAria","Bewerk deze herinnering","present.editMemory"],
  ["script:talera-v30-present-js","edit.setAttribute('aria-label','Herinnering bewerken')","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(edit,'aria-label','core.present.overlayEditAria'):(edit.setAttribute('data-i18n-aria-label','core.present.overlayEditAria'),edit.setAttribute('aria-label',__TALERA_NL_FALLBACK__)))","core.present.overlayEditAria","Herinnering bewerken","tell.editMemory"],
  ["script:talera-v5-pencil-script","pencil.title='Herinnering bewerken'","(window.TaleraI18n?.setTextAttribute?window.TaleraI18n.setTextAttribute(pencil,'title','core.present.activeEditTitle'):(pencil.setAttribute('data-i18n-title','core.present.activeEditTitle'),pencil.setAttribute('title',__TALERA_NL_FALLBACK__)))","core.present.activeEditTitle","Herinnering bewerken","tell.editMemory"],
  [
   "html",
   "liveBadge.textContent='mijn herinnering'",
   "window.TaleraI18n.setText(liveBadge,'core.present.activeOwnBadge')",
   "core.present.activeOwnBadge",
   "mijn herinnering",
   "present.myMemory"
  ],
  [
   "html",
   "div.setAttribute('aria-label','Acties bij de herinnering')",
   "window.TaleraI18n.setTextAttribute(div,'aria-label','core.present.storyActionsAria')",
   "core.present.storyActionsAria",
   "Acties bij de herinnering"
  ],
  [
   "html",
   "share.textContent='↗  Delen'",
   "window.TaleraI18n.setText(share,'core.present.storyShareButton')",
   "core.present.storyShareButton",
   "↗  Delen"
  ],
  [
   "html",
   "share.setAttribute('aria-label','Deel deze herinnering')",
   "window.TaleraI18n.setTextAttribute(share,'aria-label','core.present.storyShareAria')",
   "core.present.storyShareAria",
   "Deel deze herinnering",
   "present.shareMemory"
  ],
  [
   "version",
   "btn.textContent='Nu vernieuwen'",
   "window.TaleraI18n.setText(btn,'core.present.versionReloadButton')",
   "core.present.versionReloadButton",
   "Nu vernieuwen"
  ],
  [
   "version",
   "btn.textContent='Controleer appversie'",
   "window.TaleraI18n.setText(btn,'core.present.versionCheckButton')",
   "core.present.versionCheckButton",
   "Controleer appversie"
  ],
  [
   "version",
   "close.setAttribute('aria-label','Sluiten')",
   "window.TaleraI18n.setTextAttribute(close,'aria-label','core.present.versionCloseAria')",
   "core.present.versionCloseAria",
   "Sluiten",
   "common.close"
  ]
 ],
 "/tell": [
  [
   "html",
   "title.placeholder='Bedenk een titel…'",
   "window.TaleraI18n.setTextAttribute(title,'placeholder','core.tell.editorPosition.optionalTitlePlaceholder')",
   "core.tell.editorPosition.optionalTitlePlaceholder",
   "Bedenk een titel…"
  ],
  [
   "html",
   "title.setAttribute('aria-label','Titel van je herinnering, optioneel')",
   "window.TaleraI18n.setTextAttribute(title,'aria-label','core.tell.editorPosition.optionalTitleAria')",
   "core.tell.editorPosition.optionalTitleAria",
   "Titel van je herinnering, optioneel"
  ],
  [
   "html",
   "$('title').setAttribute('aria-label','Titel van deze herinnering')",
   "window.TaleraI18n.setTextAttribute($('title'),'aria-label','core.tell.editorPosition.workTitleAria')",
   "core.tell.editorPosition.workTitleAria",
   "Titel van deze herinnering"
  ],
  [
   "html",
   "title.setAttribute('aria-label','Titel van je herinnering, tik om te wijzigen')",
   "window.TaleraI18n.setTextAttribute(title,'aria-label','core.tell.editorPosition.editableTitleAria')",
   "core.tell.editorPosition.editableTitleAria",
   "Titel van je herinnering, tik om te wijzigen",
   "tell.storyTitle"
  ],
  [
   "html",
   "dateToggle.setAttribute('aria-label','Datum van je herinnering aanpassen')",
   "window.TaleraI18n.setTextAttribute(dateToggle,'aria-label','core.tell.editorPosition.dateToggleAria')",
   "core.tell.editorPosition.dateToggleAria",
   "Datum van je herinnering aanpassen",
   "tell.changeDateAria"
  ],
  [
   "html",
   "add.setAttribute('aria-label','Foto of video toevoegen')",
   "window.TaleraI18n.setTextAttribute(add,'aria-label','core.tell.editorPosition.addMediaAria')",
   "core.tell.editorPosition.addMediaAria",
   "Foto of video toevoegen"
  ],
  [
   "html",
   "tiles.setAttribute('aria-label','Beelden van deze herinnering. Houd vast om te verslepen.')",
   "window.TaleraI18n.setTextAttribute(tiles,'aria-label','core.tell.editorPosition.mediaTilesAria')",
   "core.tell.editorPosition.mediaTilesAria",
   "Beelden van deze herinnering. Houd vast om te verslepen."
  ],
  [
   "html",
   "dialog.setAttribute('aria-label','Dubbele foto’s gevonden')",
   "window.TaleraI18n.setTextAttribute(dialog,'aria-label','core.tell.editorPosition.duplicatesDialogAria')",
   "core.tell.editorPosition.duplicatesDialogAria",
   "Dubbele foto’s gevonden"
  ],
  [
   "html",
   "dlg.setAttribute('aria-label','Herinnering verwijderen')",
   "window.TaleraI18n.setTextAttribute(dlg,'aria-label','core.tell.editorPosition.deleteDialogAria')",
   "core.tell.editorPosition.deleteDialogAria",
   "Herinnering verwijderen",
   "present.deleteMemory"
  ],
  [
   "html",
   "sheet.setAttribute('aria-label','Is je herinnering zo goed?')",
   "window.TaleraI18n.setTextAttribute(sheet,'aria-label','core.tell.editorPosition.reviewDialogAria')",
   "core.tell.editorPosition.reviewDialogAria",
   "Is je herinnering zo goed?"
  ]
 ]
};
export function localizeLateTextPositions(html,route){
 // Bind the actual initial busy title without modifying its dynamic status controller.
 if(route==='/tell'){
  const chunks=html.split(/(<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)\s*>)/gi);
  let count=0;
  for(let i=0;i<chunks.length;i+=2)chunks[i]=chunks[i].replace(/(<[a-z][\w-]*\b[^>]*\bid="busyTitle"[^>]*>)(Foto’s klaarzetten…)(<\/[^>]+>)/gi,(_,tag,text,end)=>{
   assert.ok(!/\bdata-i18n=/.test(tag),'TALERA_BUSY_TITLE_ALREADY_BOUND');
   count++;
   return tag.slice(0,-1)+' data-i18n="core.tell.busyInitialTitle">'+text+end;
  });
  assert.equal(count,1,'TALERA_BUSY_TITLE_POSITION_DRIFT');
  html=chunks.join('');
 }

 const apply=(source,before,after,key)=>{
  assert.equal(source.split(before).length,2,'TALERA_LATE_TEXT_POSITION_DRIFT '+route+' '+key);
  return source.replace(before,()=>after);
 };
 for(const [scope,before,after,key] of lateTextPositions[route]||[]){
  if(scope==='html')html=apply(html,before,after,key);
  else if(scope.startsWith('script:')){
   const id=scope.slice(7);
   assert.match(id,/^[a-z0-9-]+$/);
   const pattern=new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>','g');
   assert.equal([...html.matchAll(pattern)].length,1,'TALERA_LATE_SCRIPT_DRIFT '+route+' '+id);
   const master=languageCatalog.nl[key];
   assert.equal(typeof master,'string','TALERA_LATE_MASTER_MISSING '+key);
   assert.equal(after.split('__TALERA_NL_FALLBACK__').length,2,'TALERA_LATE_FALLBACK_DRIFT '+key);
   const replacement=after.replace('__TALERA_NL_FALLBACK__',()=>JSON.stringify(master.trim()?master:'').replace(/</g,'\\u003c'));
   html=html.replace(pattern,(_,source)=>'<script id="'+id+'">'+apply(source,before,replacement,key)+'</script>');
  }
  else if(scope==='version'){
   const pattern=/<script id="talera-version-check-v9">([\s\S]*?)<\/script>/g;
   assert.equal([...html.matchAll(pattern)].length,1,'TALERA_VERSION_SCRIPT_DRIFT '+route);
   html=html.replace(pattern,(_,source)=>'<script id="talera-version-check-v9">'+apply(source,before,after,key)+'</script>');
  }else throw Error('TALERA_UNKNOWN_TEXT_SCOPE '+scope);
 }
 return html;
}
