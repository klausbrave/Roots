# Source Packs

A source pack teaches Roots how to think about a country, region, archive, or record type. Its practical purpose is to turn vague research into stronger tree facts and GEDCOM-compatible exports that make the Journey replay more accurate.

## Source Pack Fields

```json
{
  "id": "new-zealand-bdm",
  "country": "New Zealand",
  "records": ["birth", "marriage", "death"],
  "accessLane": "free index, paid printout",
  "bestFor": ["exact dates", "parents", "spouses", "informants"],
  "journeyUpgrades": ["birth place", "marriage place", "death date", "parent relationship confidence"],
  "privacyRules": ["recent records may require direct/family request"],
  "stopConditions": ["payment", "living-person privacy", "uncertain identity"],
  "workerPrompt": "Search only within the specified name/date/place window and preserve negative searches."
}
```

## Starter Packs

- New Zealand: BDM, Archives NZ, Papers Past, electoral rolls, probate.
- Netherlands: Open Archives, municipal civil records, population cards, church registers.
- UK and Ireland: civil registration, parish registers, census, probate, newspapers.
- Australia: state BDM, Trove, convict records, passenger lists, probate.
- United States: census, vital records, naturalization, newspapers, cemetery records.

## Contributor Rule

A good source pack is not a list of links. It explains what the source can prove, what it cannot prove, which GEDCOM fields or Journey gaps it can upgrade, what it costs, what access lane it uses, and when an AI worker must stop.
