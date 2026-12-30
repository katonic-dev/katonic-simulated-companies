"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_policy_documents.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_air_cargo_quote_draft.py",
    "tests/test_workflow_steps_aircraft_defect_deferral_review.py",
    "tests/test_workflow_steps_aircraft_maintenance_due_list.py",
    "tests/test_workflow_steps_airport_tenant_billing_check.py",
    "tests/test_workflow_steps_airworthiness_directive_applicability_pack.py",
    "tests/test_workflow_steps_baggage_claim_assessment.py",
    "tests/test_workflow_steps_cargo_booking_exception_review.py",
    "tests/test_workflow_steps_catering_uplift_reconciliation.py",
    "tests/test_workflow_steps_crew_duty_time_check.py",
    "tests/test_workflow_steps_crew_qualification_expiry_list.py",
    "tests/test_workflow_steps_crew_roster_rule_check.py",
    "tests/test_workflow_steps_delayed_bag_follow_up_list.py",
    "tests/test_workflow_steps_disruption_recovery_options_brief.py",
    "tests/test_workflow_steps_flight_delay_code_review.py",
    "tests/test_workflow_steps_flight_disruption_summary.py",
    "tests/test_workflow_steps_fuel_uplift_reconciliation.py",
    "tests/test_workflow_steps_ground_damage_event_review.py",
    "tests/test_workflow_steps_ground_handling_service_level_report.py",
    "tests/test_workflow_steps_maintenance_work_package_draft.py",
    "tests/test_workflow_steps_passenger_compensation_eligibility_check.py",
    "tests/test_workflow_steps_passenger_rebooking_options_draft.py",
    "tests/test_workflow_steps_repetitive_defect_report.py",
    "tests/test_workflow_steps_safety_occurrence_trend_report.py",
    "tests/test_workflow_steps_safety_report_triage.py",
    "tests/test_workflow_steps_slot_and_schedule_change_review.py",
    "tests/test_workflow_steps_slot_usage_report.py",
    "tests/test_workflow_steps_stand_allocation_plan_check.py",
    "tests/test_workflow_steps_technical_log_completeness_check.py",
    "tests/test_workflow_steps_turnaround_delay_review.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
