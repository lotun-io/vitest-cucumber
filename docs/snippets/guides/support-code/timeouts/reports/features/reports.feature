Feature: Reports

  @slow
  Scenario: Three monthly reports
    When the monthly report is made
    And the monthly report is made
    And the monthly report is made

  @archive
  Scenario: The yearly report
    When the yearly report is made
